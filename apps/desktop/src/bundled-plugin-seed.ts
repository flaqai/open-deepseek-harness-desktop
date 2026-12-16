/** One-time, removable installation of plugins shipped with the desktop app. */

import { createHash, randomUUID } from 'node:crypto'
import { appendFile, copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { gt, valid, validRange } from 'semver'
import { isMap, parseDocument } from 'yaml'
import { formatPersistentLogLine } from './persistent-log.ts'

export interface BundledPluginManifestEntry {
  readonly seedId: string
  readonly packageName: string
  readonly version: string
  readonly profile: string
  readonly installPolicy: 'startup' | 'manual' | 'diagnostic'
  /** Exact npm or Git spec used first so ordinary installs remain updateable. */
  readonly registrySpec?: string
  /** Keep a host-compatible npm archive instead of following its moving latest tag. */
  readonly refreshPolicy?: 'pinned'
  /** Exact historical registry versions once shipped and managed by Desktop. */
  readonly managedUpgradeFrom?: readonly string[]
  /** Reviewed registry packages whose lifecycle scripts this bundled entry requires. */
  readonly approvedBuilds?: readonly string[]
  readonly archive: string
  readonly integrity: string
}

export interface SeedBundledPluginOptions {
  readonly entry: BundledPluginManifestEntry
  readonly resourcesDirectory: string
  readonly dshHome: string
  /** Active home whose desktop archives may be copied into a candidate home. */
  readonly sourceDshHome?: string
  readonly install: (archivePath: string, entry: BundledPluginManifestEntry) => Promise<void>
  /** Merge reviewed lifecycle approvals before adopting or installing a dependency. */
  readonly prepare?: (entry: BundledPluginManifestEntry) => Promise<void>
  /** Explicit UI installs may replace a tombstone left by an earlier uninstall. */
  readonly restoreBundledVersion?: boolean
  /** Development migration for schema-1 markers produced before DSH_HOME reached the installer. */
  readonly repairLegacyMarker?: boolean
  /** Milestone updates for a desktop-owned progress surface. */
  readonly onProgress?: (progress: BundledPluginSeedProgress) => void
  readonly onReconciled?: (result: BundledPluginReconciliation) => void
}

export type SeedBundledPluginResult =
  | 'installed'
  | 'upgraded'
  | 'verified'
  | 'preserved-user-version'
  | 'removed'
  | 'unresolved'

export interface BundledPluginReconciliation {
  readonly packageName: string
  readonly targetVersion: string
  readonly recordedVersion?: string
  readonly actualVersion?: string
  readonly sourceKind?: string
  readonly ownership: 'desktop-archive' | 'desktop-registry' | 'user'
}

/** Coarse installation milestones that remain truthful across package-manager implementations. */
export type BundledPluginSeedStage = 'verifying' | 'extracting' | 'configuring'

/** Point-in-time milestone emitted while one bundled plugin is being prepared. */
export interface BundledPluginSeedProgress {
  readonly stage: BundledPluginSeedStage
  readonly progress: number
}

/** Render an arbitrary rejected value without relying on the default object stringification. */
function rejectedValueDiagnostic(value: unknown): string {
  if (value === null) return 'null'
  if (typeof value === 'string') return value
  if (typeof value === 'function') return value.name === '' ? 'anonymous function' : `function ${value.name}`
  if (typeof value === 'undefined') return 'undefined'
  if (typeof value === 'number' || typeof value === 'bigint') return value.toString()
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'symbol') return value.description === undefined ? 'symbol' : `symbol ${value.description}`
  try {
    return JSON.stringify(value)
  } catch (_serializationFailure) {
    return 'unserializable failure object'
  }
}

/** Render a bounded Error.cause chain so startup wrappers do not hide the actionable failure. */
export function bundledPluginFailureDiagnostic(error: unknown): string {
  const seen = new Set<unknown>()
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; depth < 8 && current !== undefined && !seen.has(current); depth++) {
    seen.add(current)
    const detail = current instanceof Error ? current.stack ?? current.message : rejectedValueDiagnostic(current)
    parts.push(depth === 0 ? detail : `Caused by: ${detail}`)
    current = current instanceof Error ? current.cause : undefined
  }
  return parts.join('\n')
}

/**
 * Persist a preset installation failure before the Harness supervisor starts.
 * @param logPath - Desktop Harness log path.
 * @param error - Installation failure to render.
 * @returns Completion after the diagnostic is durable.
 */
export async function appendBundledPluginFailure(logPath: string, error: unknown): Promise<void> {
  const message = bundledPluginFailureDiagnostic(error)
  await mkdir(dirname(logPath), { recursive: true })
  await appendFile(logPath, formatPersistentLogLine('bundled-plugin', 'error', message))
}

/** Reject malformed packaged metadata before it can become an install allowlist. */
export function assertBundledPluginManifestEntry(entry: unknown): asserts entry is BundledPluginManifestEntry {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    throw new TypeError('desktop: invalid bundled plugin manifest entry')
  }
  const candidate = entry as Record<string, unknown>
  const approvedBuilds = candidate.approvedBuilds
  const managedUpgradeFrom = candidate.managedUpgradeFrom
  const seedLabel = typeof candidate.seedId === 'string' ? candidate.seedId : '<unknown>'
  if (typeof candidate.seedId !== 'string'
    || !/^[a-z0-9][a-z0-9._-]*$/iu.test(candidate.seedId)
    || typeof candidate.packageName !== 'string'
    || !/^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)$/iu.test(candidate.packageName)
    || typeof candidate.profile !== 'string'
    || !/^[a-z0-9][a-z0-9._-]*$/iu.test(candidate.profile)
    || typeof candidate.version !== 'string'
    || !/^[a-z0-9][a-z0-9.+-]*$/iu.test(candidate.version)
    || typeof candidate.archive !== 'string'
    || basename(candidate.archive) !== candidate.archive
    || (candidate.installPolicy !== 'startup'
      && candidate.installPolicy !== 'manual'
      && candidate.installPolicy !== 'diagnostic')
    || (candidate.registrySpec !== undefined && (
      typeof candidate.registrySpec !== 'string'
      || !/^\S+$/u.test(candidate.registrySpec)
      || candidate.registrySpec.length > 512
    ))
    || (candidate.refreshPolicy !== undefined && candidate.refreshPolicy !== 'pinned')
    || (approvedBuilds !== undefined && (
      !Array.isArray(approvedBuilds)
      || approvedBuilds.length > 16
      || new Set(approvedBuilds).size !== approvedBuilds.length
      || approvedBuilds.some(packageName => (
        typeof packageName !== 'string'
        || !/^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)$/iu.test(packageName)
      ))
    ))
    || (managedUpgradeFrom !== undefined && (
      !Array.isArray(managedUpgradeFrom)
      || managedUpgradeFrom.length > 32
      || new Set(managedUpgradeFrom).size !== managedUpgradeFrom.length
      || managedUpgradeFrom.some(version => (
        typeof version !== 'string'
        || valid(version) === null
        || typeof candidate.version !== 'string'
        || valid(candidate.version) === null
        || !gt(candidate.version, version)
      ))
    ))
    || typeof candidate.integrity !== 'string'
    || !candidate.integrity.startsWith('sha512-')) {
    throw new TypeError(`desktop: invalid bundled plugin manifest entry ${seedLabel}`)
  }
}

function githubRepositoryIdentity(spec: string | undefined): string | undefined {
  if (spec === undefined) return undefined
  const normalized = spec.trim().replace(/^git\+/u, '')
  const shorthand = /^github:(?<repository>[^#]+)(?:#(?<fragment>.*))?$/iu.exec(normalized)
  const url = /^(?:https?|git|ssh):\/\/(?:git@)?github\.com[/:](?<repository>[^#]+)(?:#(?<fragment>.*))?$/iu.exec(normalized)
    ?? /^git@github\.com:(?<repository>[^#]+)(?:#(?<fragment>.*))?$/iu.exec(normalized)
  const match = shorthand ?? url
  const repository = match?.groups?.repository?.replace(/\.git$/iu, '').replace(/^\/+|\/+$/gu, '')
  if (repository === undefined || repository.split('/').length !== 2) return undefined
  const path = /(?:^|&)path:\/?(?<path>[^&]+)(?:&|$)/u.exec(match?.groups?.fragment ?? '')?.groups?.path
  return `github:${repository.toLowerCase()}${path === undefined ? '' : `#path:${path.replace(/\/+$/gu, '').toLowerCase()}`}`
}

function dependencyMatchesBundledEntry(
  dependencyName: string,
  dependencySpec: unknown,
  entry: BundledPluginManifestEntry,
): boolean {
  if (dependencyName === entry.packageName) return true
  if (typeof dependencySpec !== 'string') return false
  if (dependencySpec.startsWith(`npm:${entry.packageName}@`)) return true
  const expectedRepository = githubRepositoryIdentity(entry.registrySpec)
  return expectedRepository !== undefined && githubRepositoryIdentity(dependencySpec) === expectedRepository
}

interface BundledDependencyState {
  readonly present: boolean
  readonly bundleRegistered: boolean
  readonly disabledBundle?: boolean
  readonly desktopOwned: boolean
  readonly registryManaged: boolean
  readonly exactRegistryVersion?: string
  readonly dependencyName?: string
  readonly sourceKind?: 'desktop-archive' | 'registry' | 'github' | 'custom'
  readonly sourceIdentity?: string
  readonly installedVersion?: string
}

function pathIsWithin(parent: string, candidate: string): boolean {
  const path = relative(resolve(parent), resolve(candidate))
  return path === '' || (!path.startsWith('..') && !path.startsWith('/') && !path.startsWith('\\'))
}

// Recovery deselects optional Web bundles while retaining their dependency and files.
// Missing or malformed registration data alone is not evidence of a user choice.
async function isOptionalWebBundle(name: string, patch: unknown): Promise<boolean> {
  const hasPatch = typeof patch === 'string' && patch.length > 0
    || Array.isArray(patch) && patch.length > 0 && patch.every(value => typeof value === 'string' && value.length > 0)
  if (!hasPatch) return false
  const { PROFILE_TEMPLATES, PROTECTED_PLUGINS } = await import('@deepseek-ai/dsh-official-bundles')
  return !PROTECTED_PLUGINS.has(name)
    && !Object.values(PROFILE_TEMPLATES).some(template => template.bundles.some(bundle => bundle === name))
}

async function bundledDependencyState(
  packagePath: string,
  stateDirectories: readonly string[],
  entry: BundledPluginManifestEntry,
): Promise<BundledDependencyState> {
  try {
    const manifest = JSON.parse(await readFile(packagePath, 'utf8')) as {
      dependencies?: Record<string, unknown>
      devDependencies?: Record<string, unknown>
    }
    const dependency = Object.entries({ ...manifest.devDependencies, ...manifest.dependencies })
      .find(([dependencyName, dependencySpec]) => (
        dependencyMatchesBundledEntry(dependencyName, dependencySpec, entry)
      ))
    if (dependency === undefined) {
      return { present: false, bundleRegistered: false, desktopOwned: false, registryManaged: false }
    }
    const [dependencyName, dependencySpec] = dependency
    const profile = manifest as typeof manifest & { dsh?: { profile?: { bundles?: unknown } } }
    const bundles = profile.dsh?.profile?.bundles
    const bundleRegistered = Array.isArray(bundles) && bundles.includes(dependencyName)
    const filePath = typeof dependencySpec === 'string' && dependencySpec.startsWith('file:')
      ? resolve(dirname(packagePath), dependencySpec.slice('file:'.length))
      : undefined
    const registrySpecifier = typeof dependencySpec === 'string'
      ? dependencyName === entry.packageName
        ? dependencySpec
        : dependencySpec.startsWith(`npm:${entry.packageName}@`)
          ? dependencySpec.slice(`npm:${entry.packageName}@`.length)
          : undefined
      : undefined
    const registryRange = registrySpecifier === undefined ? undefined : validRange(registrySpecifier)
    const registryManaged = registryRange !== undefined && registryRange !== null
    const exactRegistryVersion = dependencyName === entry.packageName
      && registrySpecifier !== undefined
      && valid(registrySpecifier) !== null
      ? registrySpecifier
      : undefined
    let disabledBundle = false
    let installedVersion: string | undefined
    try {
      const nodeModules = join(dirname(packagePath), 'node_modules')
      const installedPackagePath = resolve(nodeModules, ...dependencyName.split('/'), 'package.json')
      if (pathIsWithin(nodeModules, installedPackagePath)) {
        const installed = JSON.parse(await readFile(installedPackagePath, 'utf8')) as {
          name?: unknown
          version?: unknown
          dsh?: { bundle?: { patch?: unknown } }
        }
        if (installed.name === entry.packageName
          && typeof installed.version === 'string'
          && valid(installed.version) !== null) {
          installedVersion = installed.version
          if (!bundleRegistered && entry.profile === 'web' && dependencyName === entry.packageName
            && typeof manifest.dependencies?.[dependencyName] === 'string'
            && Array.isArray(bundles) && bundles.every(name => typeof name === 'string')) {
            disabledBundle = await isOptionalWebBundle(dependencyName, installed.dsh?.bundle?.patch)
          }
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
    const desktopOwned = dependencyName === entry.packageName
      && filePath !== undefined
      && stateDirectories.some(stateDirectory => pathIsWithin(stateDirectory, filePath))
    const repositoryIdentity = typeof dependencySpec === 'string'
      ? githubRepositoryIdentity(dependencySpec)
      : undefined
    const sourceKind = desktopOwned
      ? 'desktop-archive'
      : registryManaged
        ? 'registry'
        : repositoryIdentity === undefined
          ? 'custom'
          : 'github'
    const sourceIdentity = desktopOwned
      ? `desktop-archive:${entry.archive}`
      : sourceKind === 'registry'
        ? `registry:${dependencyName}`
        : repositoryIdentity ?? `custom:${createHash('sha256').update(String(dependencySpec)).digest('hex')}`
    return {
      present: true,
      bundleRegistered,
      disabledBundle,
      desktopOwned,
      registryManaged,
      ...(exactRegistryVersion === undefined ? {} : { exactRegistryVersion }),
      dependencyName,
      sourceKind,
      sourceIdentity,
      ...(installedVersion === undefined ? {} : { installedVersion }),
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      return { present: false, bundleRegistered: false, desktopOwned: false, registryManaged: false }
    }
    throw error
  }
}

async function markerExists(path: string): Promise<boolean> {
  try {
    await readFile(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

interface BundledPluginSeedMarker {
  readonly schema: number
  readonly version?: string
  readonly ownership?: 'desktop' | 'external'
  readonly handledBundledVersion?: string
  readonly installedVersion?: string
  readonly state?: 'installed' | 'removed' | 'unresolved'
  readonly managedOwnership?: 'desktop-archive' | 'desktop-registry' | 'user'
  readonly damaged?: boolean
}

async function readSeedMarker(path: string): Promise<BundledPluginSeedMarker | undefined> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { schema: 0, damaged: true }
    }
    const value = parsed as {
      schema?: unknown
      version?: unknown
      ownership?: unknown
      handledBundledVersion?: unknown
      installedVersion?: unknown
      state?: unknown
    }
    const version = typeof value.version === 'string' ? value.version : undefined
    const ownership = value.ownership === 'desktop' || value.ownership === 'external'
      ? value.ownership
      : undefined
    return {
      schema: typeof value.schema === 'number' ? value.schema : 0,
      ...(version === undefined ? {} : { version }),
      ...(ownership === undefined ? {} : { ownership }),
      ...(typeof value.handledBundledVersion === 'string'
        ? { handledBundledVersion: value.handledBundledVersion }
        : {}),
      ...(typeof value.installedVersion === 'string' ? { installedVersion: value.installedVersion } : {}),
      ...(value.state === 'installed' || value.state === 'removed' || value.state === 'unresolved'
        ? { state: value.state }
        : {}),
      ...(value.ownership === 'desktop-archive'
        || value.ownership === 'desktop-registry'
        || value.ownership === 'user'
        ? { managedOwnership: value.ownership }
        : {}),
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    if (error instanceof SyntaxError) return { schema: 0, damaged: true }
    throw error
  }
}

async function snapshotVersionHeld(
  dshHome: string,
  entry: BundledPluginManifestEntry,
  marker: BundledPluginSeedMarker,
): Promise<boolean> {
  const installedVersion = marker.installedVersion ?? marker.version
  if (installedVersion === undefined) return false
  try {
    const value = JSON.parse(await readFile(
      join(dshHome, 'bundled-plugins', 'snapshot-version-hold.json'),
      'utf8',
    )) as { schema?: unknown; versions?: Array<{ seedId?: unknown; version?: unknown }> }
    return value.schema === 1 && Array.isArray(value.versions) && value.versions.some(version => (
      version.seedId === entry.seedId && version.version === installedVersion
    ))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    return false
  }
}

/**
 * Check the durable uninstall-aware seed marker for one packaged entry.
 * @param dshHome - Harness home directory that owns bundled-plugin state.
 * @param entry - Exact allowlisted packaged plugin.
 * @returns Whether startup or a prior deferred install has already handled the entry.
 */
export async function hasBundledPluginSeedMarker(
  dshHome: string,
  entry: BundledPluginManifestEntry,
): Promise<boolean> {
  assertBundledPluginManifestEntry(entry)
  return markerExists(join(dshHome, 'bundled-plugins', `${entry.seedId}.seeded.json`))
}

/**
 * Detect the development-only legacy marker format that may have been written
 * even though the plugin command targeted a different Harness home.
 * @param dshHome - Harness home directory that owns bundled-plugin state.
 * @param entry - Exact allowlisted packaged plugin.
 * @returns Whether an existing marker predates schema 2.
 */
export async function hasLegacyBundledPluginSeedMarker(
  dshHome: string,
  entry: BundledPluginManifestEntry,
): Promise<boolean> {
  assertBundledPluginManifestEntry(entry)
  const marker = await readSeedMarker(join(dshHome, 'bundled-plugins', `${entry.seedId}.seeded.json`))
  return marker !== undefined && marker.schema < 2
}

/** Skip startup work for a disabled bundle or an exact durable marker. */
export async function bundledPluginSeedIsSettled(
  dshHome: string,
  entry: BundledPluginManifestEntry,
  repairLegacyMarker = false,
  sourceDshHome = dshHome,
): Promise<boolean> {
  assertBundledPluginManifestEntry(entry)
  const marker = await readSeedMarker(join(dshHome, 'bundled-plugins', `${entry.seedId}.seeded.json`))
  const dependency = await bundledDependencyState(
    join(dshHome, 'profiles', entry.profile, 'package.json'),
    [join(dshHome, 'bundled-plugins'), join(sourceDshHome, 'bundled-plugins')],
    entry,
  )
  if (dependency.disabledBundle && !marker?.damaged) return true
  if (marker === undefined) return false
  if (repairLegacyMarker && marker.schema < 2) return false
  if (marker.schema < 4) return false
  if (marker.handledBundledVersion !== entry.version) return false
  if (marker.state === 'removed') return !dependency.present
  if (marker.state !== 'installed'
    || !dependency.present
    || !dependency.bundleRegistered
    || dependency.installedVersion === undefined) return false
  if (marker.installedVersion !== dependency.installedVersion) return false
  if (await snapshotVersionHeld(dshHome, entry, marker)) return true
  const approvedBuilds = entry.approvedBuilds ?? []
  if (approvedBuilds.length === 0) return true
  try {
    const source = await readFile(join(
      dshHome, 'profiles', entry.profile, 'pnpm-workspace.yaml',
    ), 'utf8')
    const document = parseDocument(source)
    if (document.errors.length > 0) return false
    const allowBuilds = document.get('allowBuilds', true)
    if (!isMap(allowBuilds)) return false
    return approvedBuilds.every((packageName) => {
      const value = allowBuilds.get(packageName)
      return value === true || value === false
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

/**
 * Check whether dependency health deliberately removed this plugin from the active profile.
 * A deferred installer must not undo quarantine automatically; an explicit user install may.
 *
 * @param dshHome - Harness home directory that owns quarantine state.
 * @param entry - allowlisted packaged plugin being considered for deferred installation.
 * @returns Whether a matching durable quarantine record exists.
 */
export async function hasBundledPluginQuarantineRecord(
  dshHome: string,
  entry: BundledPluginManifestEntry,
): Promise<boolean> {
  assertBundledPluginManifestEntry(entry)
  try {
    const parsed = JSON.parse(await readFile(join(dshHome, 'quarantine', 'profile-plugins.json'), 'utf8')) as {
      plugins?: Array<{ profile?: unknown; packageName?: unknown }>
    }
    return Array.isArray(parsed.plugins) && parsed.plugins.some(record => (
      record.profile === entry.profile && record.packageName === entry.packageName
    ))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function writeMarker(
  path: string,
  entry: BundledPluginManifestEntry,
  dependency: BundledDependencyState,
  state: 'installed' | 'removed' | 'unresolved',
  ownership: 'desktop-archive' | 'desktop-registry' | 'user',
): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify({
      schema: 4,
      seedId: entry.seedId,
      packageName: entry.packageName,
      dependencyName: dependency.dependencyName ?? entry.packageName,
      handledBundledVersion: entry.version,
      ...(dependency.installedVersion === undefined ? {} : { installedVersion: dependency.installedVersion }),
      state,
      ownership,
      ...(dependency.sourceIdentity === undefined ? {} : { sourceIdentity: dependency.sourceIdentity }),
      seededAt: new Date().toISOString(),
    }, null, 2)}\n`, { flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

/**
 * Install a complete first-start preset set in one package-manager invocation.
 * Caller owns the candidate transaction; markers are written only after all installed versions match.
 * @param entries - Startup-only, validated preset entries.
 * @param resources - Packaged archive directory.
 * @param home - Exclusively owned candidate home.
 * @param prepare - Merge build approvals without overriding an explicit denial.
 * @param install - One bounded local-archive install operation.
 */
export async function seedBundledPluginsBatch(
  entries: readonly BundledPluginManifestEntry[], resources: string, home: string,
  prepare: (entry: BundledPluginManifestEntry) => Promise<void>,
  install: (archives: readonly string[]) => Promise<void>,
): Promise<void> {
  const state = join(home, 'bundled-plugins')
  await mkdir(state, { recursive: true })
  const archives: string[] = []
  for (const entry of entries) {
    const source = await verifyBundledPluginArchive(resources, entry)
    const destination = join(state, entry.archive)
    await copyFile(source, destination)
    archives.push(destination)
    await prepare(entry)
  }
  if (archives.length === 0) return
  await install(archives)
  for (const entry of entries) {
    const dependency = await bundledDependencyState(join(home, 'profiles', entry.profile, 'package.json'), [state], entry)
    if (!dependency.present || !dependency.bundleRegistered || dependency.installedVersion !== entry.version) {
      throw new Error(`desktop: bundled batch did not materialize ${entry.packageName}@${entry.version}`)
    }
  }
  for (const entry of entries) {
    const dependency = await bundledDependencyState(join(home, 'profiles', entry.profile, 'package.json'), [state], entry)
    await writeMarker(join(state, `${entry.seedId}.seeded.json`), entry, dependency, 'installed', 'desktop-archive')
  }
}

/**
 * Verify one packaged archive without installing it or creating a seed marker.
 * Diagnostic-only entries use this path so a lab exercise cannot become a
 * normal preset merely by being carried in the application resources.
 */
export async function verifyBundledPluginArchive(
  resourcesDirectory: string,
  entry: BundledPluginManifestEntry,
): Promise<string> {
  assertBundledPluginManifestEntry(entry)
  const source = join(resourcesDirectory, entry.archive)
  const bytes = await readFile(source)
  const actualIntegrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  if (actualIntegrity !== entry.integrity) {
    throw new Error(`desktop: bundled plugin integrity mismatch for ${entry.packageName}`)
  }
  return source
}

/** Seed or advance a desktop-owned preset; the durable marker survives a later user uninstall. */
export async function seedBundledPlugin(options: SeedBundledPluginOptions): Promise<SeedBundledPluginResult> {
  const {
    entry, resourcesDirectory, dshHome, sourceDshHome = dshHome, install, prepare,
    restoreBundledVersion = false, repairLegacyMarker = false, onProgress, onReconciled,
  } = options
  assertBundledPluginManifestEntry(entry)
  const stateDirectory = join(dshHome, 'bundled-plugins')
  const markerPath = join(stateDirectory, `${entry.seedId}.seeded.json`)
  const dependencyPath = join(dshHome, 'profiles', entry.profile, 'package.json')
  let dependency = await bundledDependencyState(
    dependencyPath,
    [stateDirectory, join(sourceDshHome, 'bundled-plugins')],
    entry,
  )
  const marker = await readSeedMarker(markerPath)
  const legacyMarker = marker !== undefined
    && marker.damaged !== true
    && marker.schema >= 1
    && marker.schema < 4
  const packagedVersion = valid(entry.version)
  const installedVersion = dependency.installedVersion === undefined ? null : valid(dependency.installedVersion)
  const installedIsNewer = packagedVersion !== null && installedVersion !== null && gt(installedVersion, packagedVersion)
  const exactHistoricalRegistry = dependency.exactRegistryVersion !== undefined
    && dependency.installedVersion === dependency.exactRegistryVersion
    && (entry.managedUpgradeFrom ?? []).includes(dependency.exactRegistryVersion)
  const ownership: BundledPluginReconciliation['ownership'] = dependency.desktopOwned
    ? 'desktop-archive'
    : marker?.managedOwnership === 'desktop-registry' && dependency.registryManaged
      ? 'desktop-registry'
      : legacyMarker && exactHistoricalRegistry
        ? 'desktop-registry'
        : 'user'
  onReconciled?.({
    packageName: entry.packageName,
    targetVersion: entry.version,
    ...(marker?.installedVersion === undefined && marker?.version === undefined
      ? {}
      : { recordedVersion: marker.installedVersion ?? marker.version }),
    ...(dependency.installedVersion === undefined ? {} : { actualVersion: dependency.installedVersion }),
    ...(dependency.sourceKind === undefined ? {} : { sourceKind: dependency.sourceKind }),
    ownership,
  })

  if (!restoreBundledVersion && dependency.disabledBundle && !marker?.damaged) {
    onProgress?.({ stage: 'configuring', progress: 100 })
    return 'preserved-user-version'
  }
  if (!restoreBundledVersion && marker?.damaged === true) {
    if (!dependency.present || !dependency.bundleRegistered || dependency.installedVersion === undefined) {
      await writeMarker(markerPath, entry, dependency, 'unresolved', 'user')
      return 'unresolved'
    }
    await prepare?.(entry)
    await writeMarker(markerPath, entry, dependency, 'installed', 'user')
    return 'preserved-user-version'
  }
  if (!restoreBundledVersion && marker !== undefined && await snapshotVersionHeld(dshHome, entry, marker)) {
    if (!dependency.present) {
      await writeMarker(markerPath, entry, dependency, 'removed', ownership)
      return 'removed'
    }
    if (!dependency.bundleRegistered || dependency.installedVersion === undefined) {
      await writeMarker(markerPath, entry, dependency, 'unresolved', ownership)
      return 'unresolved'
    }
    await prepare?.(entry)
    await writeMarker(markerPath, entry, dependency, 'installed', ownership)
    return ownership === 'user' ? 'preserved-user-version' : 'verified'
  }
  if (!dependency.present && marker !== undefined && (!repairLegacyMarker || marker.schema >= 2)
    && !restoreBundledVersion) {
    await writeMarker(markerPath, entry, dependency, 'removed', marker.managedOwnership ?? 'user')
    return 'removed'
  }
  if (dependency.present
    && (!dependency.bundleRegistered || dependency.installedVersion === undefined)
    && !restoreBundledVersion) {
    await prepare?.(entry)
    await writeMarker(markerPath, entry, dependency, 'unresolved', ownership)
    return 'unresolved'
  }
  const packagedAhead = packagedVersion !== null && installedVersion !== null && gt(packagedVersion, installedVersion)
  const shouldUpgradeManagedArchive = dependency.desktopOwned
    && marker !== undefined
    && ownership === 'desktop-archive'
    && packagedAhead
  const shouldUpgradeManagedRegistry = dependency.registryManaged
    && packagedAhead
    && (ownership === 'desktop-registry' || exactHistoricalRegistry)
  const shouldInstall = restoreBundledVersion
    || !dependency.present
    || shouldUpgradeManagedArchive
    || shouldUpgradeManagedRegistry

  if (!shouldInstall) {
    await prepare?.(entry)
    onProgress?.({ stage: 'configuring', progress: 90 })
    const retainedOwnership = ownership
    await writeMarker(markerPath, entry, dependency, 'installed', retainedOwnership)
    onProgress?.({ stage: 'configuring', progress: 100 })
    return retainedOwnership === 'user' || installedIsNewer ? 'preserved-user-version' : 'verified'
  }

  onProgress?.({ stage: 'verifying', progress: 8 })
  const source = await verifyBundledPluginArchive(resourcesDirectory, entry)
  await mkdir(stateDirectory, { recursive: true })
  const stableArchive = join(stateDirectory, entry.archive)
  await copyFile(source, stableArchive)
  await prepare?.(entry)
  onProgress?.({ stage: 'extracting', progress: 46 })
  await install(stableArchive, entry)
  dependency = await bundledDependencyState(
    dependencyPath,
    [stateDirectory, join(sourceDshHome, 'bundled-plugins')],
    entry,
  )
  if (!dependency.present || !dependency.bundleRegistered || dependency.installedVersion !== entry.version) {
    throw new Error(
      `desktop: bundled install verification failed for ${entry.packageName}; expected ${entry.version}, actual ${dependency.installedVersion ?? 'missing'}, bundleRegistered=${dependency.bundleRegistered}`,
    )
  }
  onProgress?.({ stage: 'configuring', progress: 90 })
  await writeMarker(markerPath, entry, dependency, 'installed', 'desktop-archive')
  onProgress?.({ stage: 'configuring', progress: 100 })
  return installedVersion === null ? 'installed' : 'upgraded'
}
