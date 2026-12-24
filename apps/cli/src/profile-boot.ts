import { DEFAULT_PROFILE_BUNDLES, PROFILE_TEMPLATES } from '@deepseek-ai/dsh-official-bundles'
/**
 * Shared profile boot for every `dsh` surface: resolve the profile, stack its
 * patch layers (bundle layers in `dsh.profile.bundles` order, the profile's
 * own `cordis.patch.yml`, `--patch` overlays, the telemetry switch), mount the
 * tree over the profile's empty root config, apply its selected patch-reload
 * lifecycle, and wire fail-loud plus bounded shutdown.
 *
 * App flags are not the launcher's business: the invocation's inner arguments
 * are provided to the tree through `ctx.cmdlineArgs`, where any injected app
 * plugin may read the same immutable snapshot.
 * @module @deepseek-ai/dsh/profile-boot
 */

import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { FiberState, type Context } from '@deepseek-ai/cordis'
import type { PatchOptions } from '@deepseek-ai/cordis-plugin-include'
import type { EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import {
  boot, getDshRuntimeVersion,
  acquireProfilePluginMutationLock,
  createProfilePluginSnapshot,
  finalizeProfilePluginSnapshot,
  composeEntries,
  createRuntimeResolution,
  initProfile,
  installFailLoud,
  loadDiagnosticProfile,
  loadOptionalPatches,
  loadOverlayPatches,
  loadProfile,
  reportSkippedBundles,
  reportBundlePluginWarnings,
  PluginPackages,
  classifyProfileDiagnostic,
  createProfileDiagnosticReport,
  readProfileDiagnosticReport,
  readProfilePatches,
  readProfileManifest,
  hasUnavailableProfileArchives,
  inspectProfileBundleEntryOwnership,
  inspectUnresolvableProfileBundleEntries,
  quarantineProfilePluginAfterLoadFailure,
  repairProfileDependencies,
  resolveProfileLoaderModule,
  resolveProfileDir,
  PROFILE_PATCH_FILENAME,
  writeProfileDiagnosticReport,
  type Profile,
  type ProfileContext,
  type ProfileBundleEntryOwnership,
  type ProfileDiagnostic,
  type UnresolvableProfileBundleEntry,
  prepareDiagnosticRuntimeDirectories,
  prepareDiagnosticSettingsDocument,
  type RuntimeResolution,
} from '@deepseek-ai/dsh-app-boot'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { installProxyFromEnvironment } from '@deepseek-ai/dsh-http-proxy'
import { DSH_LAUNCH_ENVIRONMENT_KEY, type LaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'
import { TypertContributorFailure } from '@deepseek-ai/dsh-typert-loader'
import { provideCmdline, type AppReady } from '@deepseek-ai/dsh-cmdline'
import { createProcessShutdown, type ProcessShutdown } from './process-shutdown.ts'
import { INSTALL_ANCHOR } from './install-anchor.ts'
import { runProfilePackageManager } from './profile-package-manager.ts'
import type { DesktopSafeLaunch } from './desktop-safe-mode.ts'
import { withDesktopCodexProxy } from './desktop-codex-proxy.ts'

const NAME = 'dsh'

/** Launcher-owned readiness signal committed only after boot and host setup succeed. */
function createAppReady(): { service: AppReady; commit(): void } {
  let ready = false
  const listeners = new Set<() => void>()
  return {
    service: {
      onReady(listener) {
        if (ready) {
          listener()
          return () => {}
        }
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    commit() {
      if (ready) return
      ready = true
      for (const listener of [...listeners]) listener()
      listeners.clear()
    },
  }
}

/**
 * The home-level user patch layer (`$DSH_HOME/cordis.patch.yml`), applied
 * over every profile's own layer. Resolved per call, not at module load:
 * `$DSH_HOME` may be set by the test or launcher after import.
 * @returns the absolute patch-file path.
 */
export function homePatchPath(): string {
  return join(resolveDshHome(), PROFILE_PATCH_FILENAME)
}


/** The empty root entry list every profile tree patches over. */
const PROFILE_ROOT_CONFIG = `# dsh profile root — an empty entry list. The tree is composed as patches:
# each bundle in package.json's dsh.profile.bundles, then cordis.patch.yml, then any
# --patch overlays. Edit cordis.patch.yml, not this file.
[]
`

/** Root config filename inside a profile directory. */
export const PROFILE_ROOT_FILENAME = 'cordis.yml'

/**
 * Return a module anchor above the active diagnostic Profile so Node fallback
 * lookup cannot see that Profile's third-party node_modules. Installation
 * packages are supplied by the immutable runtime resolution.
 * @param profileDir - Absolute active Profile directory.
 * @returns file URL outside the active Profile's dependency tree.
 */
export function diagnosticProfileModuleBaseUrl(profileDir: string): string {
  return pathToFileURL(join(profileDir, '..', 'package.json')).href
}

/**
 * Replace the named custom profile with a fresh copy of one shipped template.
 * This copies only the template's bundle list; local state from the
 * same-named shipped profile is not read, and no inheritance metadata is
 * persisted. The new profile is assembled in a `.<name>.staging-*` directory
 * under the profiles directory and moved into place; only then is any previous
 * target directory, including its dependencies and user patch, deleted. A
 * failed move restores the previous directory; when restoring also fails, it
 * stays in the staging directory. Shipped profile names, compared without
 * case, are reserved. Concurrent replacements leave one complete copy; each
 * one either succeeds or reports the concurrent recreation.
 * @param name - the profile name to create or replace.
 * @param fromDefaultProfile - shipped profile template to copy.
 * @param home - Harness home containing the profile directory.
 * @throws when the template is unknown, the target name is shipped, another process recreates the target
 *   between the two renames, or a file-system operation fails; a restore failure is an `AggregateError`
 *   that names the staging path holding the previous profile.
 */
export function initializeProfileFromDefault(
  name: string,
  fromDefaultProfile: string,
  home: string = resolveDshHome(),
): void {
  const dir = resolveProfileDir(name, home)
  const template = Object.hasOwn(PROFILE_TEMPLATES, fromDefaultProfile)
    ? PROFILE_TEMPLATES[fromDefaultProfile as keyof typeof PROFILE_TEMPLATES]
    : undefined
  if (template === undefined) {
    const expected = Object.keys(PROFILE_TEMPLATES).sort().map(value => JSON.stringify(value)).join(', ')
    throw new Error(
      `${NAME}: unknown default profile ${JSON.stringify(fromDefaultProfile)}; expected one of ${expected}`,
    )
  }
  // Case-insensitive file systems resolve a case variant such as `Web` to the shipped directory.
  const shipped = Object.keys(PROFILE_TEMPLATES).find(shippedName => shippedName.toLowerCase() === name.toLowerCase())
  if (shipped !== undefined) {
    throw new Error(
      `${NAME}: profile ${JSON.stringify(name)} names shipped profile ${JSON.stringify(shipped)} and cannot be a custom profile target; `
      + 'omit --from-default-profile to use it',
    )
  }
  mkdirSync(dirname(dir), { recursive: true })
  // The staging directory sits beside the target so both renames stay on one filesystem.
  const staging = mkdtempSync(join(dirname(dir), `.${name}.staging-`))
  const previous = join(staging, 'previous')
  try {
    const fresh = join(staging, 'new', name)
    initProfile(fresh, template.bundles)
    let moved = false
    try {
      renameSync(dir, previous)
      moved = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    try {
      renameSync(fresh, dir)
    } catch (error) {
      // Windows reports EPERM instead of EEXIST or ENOTEMPTY, so the target's state identifies a concurrent winner.
      if (existsSync(dir)) {
        // The concurrent replacement supersedes the previous profile.
        rmSync(previous, { recursive: true, force: true })
        throw new Error(`${NAME}: profile ${JSON.stringify(name)} was recreated concurrently at ${dir}`, { cause: error })
      }
      if (moved) {
        try {
          renameSync(previous, dir)
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            `${NAME}: profile replacement failed and ${dir} could not be restored from ${previous}`,
          )
        }
      }
      throw error
    }
  } catch (error) {
    // A previous profile that could not be restored stays in staging at the reported path.
    if (!existsSync(previous)) rmSync(staging, { recursive: true, force: true })
    throw error
  }
  try {
    rmSync(staging, { recursive: true, force: true })
  } catch (error) {
    // The replacement is complete; leftover files only occupy space.
    process.stderr.write(`${NAME}: replaced profile ${JSON.stringify(name)} but could not remove ${staging}: ${String(error)}\n`)
  }
}

/** A package name reserved for modules supplied by the running Harness installation. */
const IN_BOX_PACKAGE_PREFIX = '@deepseek-ai/dsh-'

/** Third-party modules that own process-global routes/services and cannot be mounted twice. */
const SINGLETON_PLUGIN_MODULES = new Set(['dsh-better-sidebar'])

/**
 * Temporarily disable later duplicate rows for known third-party singleton plugins.
 *
 * Better Sidebar was historically mounted from a hand-written profile patch and is
 * now also available as a bundle. Keeping both rows active makes both instances
 * register `/sidebar/api`, which aborts the entire profile before diagnostics can
 * render. The first enabled row remains authoritative; only later duplicates are
 * disabled in memory, so user configuration is preserved and can still be edited.
 *
 * @param patchLayers - effective patch layers in application order.
 * @returns id-targeted disable overlays for later singleton duplicates.
 */
export function quarantineDuplicateSingletonLoaderEntries(
  patchLayers: readonly (readonly PatchOptions[])[],
): PatchOptions[] {
  const firstByModule = new Map<string, string>()
  const recovered: PatchOptions[] = []
  for (const row of composeEntries(patchLayers.map(layer => [...layer]))) {
    if (typeof row.id !== 'string' || typeof row.name !== 'string'
      || !SINGLETON_PLUGIN_MODULES.has(row.name) || row.disabled === true) continue
    const first = firstByModule.get(row.name)
    if (first === undefined) {
      firstByModule.set(row.name, row.id)
      continue
    }
    if (first === row.id) continue
    recovered.push({ id: row.id, disabled: true })
    process.stderr.write(
      `${NAME}: temporarily disabled duplicate singleton loader entry ${JSON.stringify(row.id)} (${row.name}); `
      + `entry ${JSON.stringify(first)} already owns this plugin. Remove the legacy duplicate from cordis.patch.yml.\n`,
    )
  }
  return recovered
}

/**
 * Return temporary disable patches for stale user loader rows that name an
 * in-box package no longer supplied by this Harness installation.
 *
 * A development checkout can be upgraded while its private profile survives
 * between runs.  In that case an old user `cordis.patch.yml` can insert a
 * removed client module (for example a retired UI package).  Letting that one
 * row reach Loader makes the complete Host fail to boot.  We deliberately
 * constrain this recovery to user-introduced `@deepseek-ai/dsh-*` rows:
 * third-party packages and shipped bundle rows retain their ordinary
 * fail-loud behaviour, and fixing or restoring the package re-enables the
 * row on the next launch without rewriting user configuration.
 *
 * @param bundlePatches - patches owned by the current installation.
 * @param userPatches - profile and home patches owned by the user.
 * @param profileDir - module-resolution anchor for the active profile.
 * @param resolveModule - injectable resolver for focused tests.
 * @returns id-targeted disable patches safe to append as the highest layer.
 */
export function quarantineStaleInBoxLoaderEntries(
  bundlePatches: readonly PatchOptions[],
  userPatches: readonly PatchOptions[],
  profileDir: string,
  resolveModule: (name: string) => void = (name) => { createRequire(join(profileDir, 'package.json')).resolve(name) },
): PatchOptions[] {
  const bundleRows = new Map<string, EntryOptions>()
  for (const row of composeEntries([[...bundlePatches]])) {
    if (typeof row.id === 'string') bundleRows.set(row.id, row)
  }
  const recovered: PatchOptions[] = []
  for (const row of composeEntries([[...bundlePatches], [...userPatches]])) {
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || !row.name.startsWith(IN_BOX_PACKAGE_PREFIX)) continue
    // A bundle row with the same module name belongs to the running app. Do
    // not hide an incomplete/corrupt installation behind profile recovery.
    if (bundleRows.get(row.id)?.name === row.name) continue
    try {
      resolveModule(row.name)
    } catch {
      recovered.push({ id: row.id, disabled: true })
      process.stderr.write(
        `${NAME}: temporarily disabled stale user loader entry ${JSON.stringify(row.id)} (${row.name}); `
        + 'the running Harness no longer provides that in-box module. Restore or update the user patch to re-enable it.\n',
      )
    }
  }
  return recovered
}

/**
 * Load a resolved profile for `name` and (re)write the empty root config. The
 * root is always rewritten: the whole composition is patch layers, and the
 * vendored Loader's tree write-back (a plugin self-disposing persists the
 * current tree) can bake composed rows into this file — which would duplicate
 * every bundle insert on the next boot. The file exists on disk only because
 * the Loader needs a real include root to anchor `baseUrl` at the profile
 * directory (the config dump anchors on the same file, so both compose over
 * the identical base).
 * @param name - the profile name.
 * @param userLayer - `false` skips parsing `cordis.patch.yml` (the default dump).
 * @param fromDefaultProfile - shipped template that replaces the profile before loading it.
 * @returns the loaded profile.
 * @throws when explicit initialization names an unknown template or a shipped target.
 */
export function prepareProfile(name: string, userLayer = true, fromDefaultProfile?: string): Profile {
  if (fromDefaultProfile !== undefined) initializeProfileFromDefault(name, fromDefaultProfile)
  const profile = loadProfile(NAME, name, INSTALL_ANCHOR, undefined, { userLayer })
  reportSkippedBundles(NAME, profile)
  writeFileSync(join(profile.dir, PROFILE_ROOT_FILENAME), PROFILE_ROOT_CONFIG)
  return profile
}

/** Load the installation-owned diagnostic composition without parsing user-owned Profile files. */
function prepareDiagnosticProfile(name: string): Profile {
  const profile = loadDiagnosticProfile(NAME, name, INSTALL_ANCHOR)
  writeFileSync(join(profile.dir, PROFILE_ROOT_FILENAME), PROFILE_ROOT_CONFIG)
  return profile
}

/** One profile's patch layers, in application order. */
interface ComposedProfile {
  profile: Profile
  /** Immutable package lookup generation used by this invocation. */
  resolution: RuntimeResolution
  overlayPaths: readonly string[]
  startupQuarantine: readonly PatchOptions[]
  /** Bundle layers concatenated — the part below the user layers on a live reload. */
  bundlePatches: PatchOptions[]
  /** The home-level user layer (`$DSH_HOME/cordis.patch.yml`), applied after the profile's own. */
  homePatches: PatchOptions[]
  /** Layers above the user layers on a live reload: `--patch` overlays and the telemetry switch. */
  overlays: PatchOptions[]
  /** Invocation-owned data root removed when diagnostic mode settles. */
  diagnosticRuntimeRoot?: string
}

/** The full patch stack of one composed profile, in application order. */
function allPatches(composed: ComposedProfile): PatchOptions[] {
  return withDesktopCodexProxy([
    ...composed.bundlePatches,
    ...composed.profile.patches,
    ...composed.homePatches,
    ...composed.overlays,
  ], process.env)
}

/**
 * Load `name` and compose its effective patch stack: bundle layers in
 * `dsh.profile.bundles` order (a base-backed profile gets the base bundle's
 * platform-gated shell rows), the profile's user layer, the home-level user
 * layer (`$DSH_HOME/cordis.patch.yml` — machine-local preferences that apply
 * to every profile, so it outranks the per-profile layer), `--patch` overlays,
 * then the telemetry switch.
 * @param name - the profile name.
 * @param patchFiles - `--patch` overlay paths, in argv order.
 * @param fromDefaultProfile - shipped template that replaces the named profile.
 * @param resolvedProfile - application-owned profile and installation.
 * @returns the profile and its patch layers.
 */
async function composeProfile(
  name: string,
  patchFiles: readonly string[],
  diagnosticMode: boolean,
  fromDefaultProfile?: string,
  resolvedProfile?: ResolvedProfileRuntime,
  safe?: DesktopSafeLaunch,
  runtimeRoot?: string,
): Promise<ComposedProfile> {
  let profile: Profile
  if (safe && runtimeRoot) {
    const { prepareDesktopSafeProfile } = await import('./desktop-safe-mode.ts')
    profile = prepareDesktopSafeProfile(runtimeRoot, resolveDshHome(), INSTALL_ANCHOR, safe.isolated)
    writeFileSync(join(profile.dir, PROFILE_ROOT_FILENAME), PROFILE_ROOT_CONFIG)
  } else {
    profile = diagnosticMode ? prepareDiagnosticProfile(name) : resolvedProfile?.profile ?? prepareProfile(name, true, fromDefaultProfile)
  }
  if (resolvedProfile !== undefined) writeFileSync(join(profile.dir, PROFILE_ROOT_FILENAME), PROFILE_ROOT_CONFIG)
  const resolutionOptions = {
    ...(runtimeRoot ? { home: runtimeRoot } : {}),
    installAnchor: resolvedProfile?.installAnchor ?? INSTALL_ANCHOR, profile,
  }
  const resolution = await createRuntimeResolution(resolutionOptions)
  reportBundlePluginWarnings(NAME, resolution)
  const homePatches = diagnosticMode ? [] : loadOptionalPatches(NAME, homePatchPath()) ?? []
  const diagnosticRuntime = diagnosticMode && !safe ? prepareDiagnosticRuntimeDirectories() : undefined
  let overlays: PatchOptions[]
  if (safe && runtimeRoot) {
    const { safeModeOverlays } = await import('./desktop-safe-mode.ts')
    overlays = safeModeOverlays(safe.isolated)
    overlays.push({ id: 'settings', config: { path: prepareDiagnosticSettingsDocument(runtimeRoot), watch: false } })
    if (safe.isolated) overlays.push(
      { id: 'session-persistence-jsonl', config: { root: join(runtimeRoot, 'sessions') } },
      { id: 'storage-json', config: { root: join(runtimeRoot, 'storages') } },
      { id: 'attachment-local', config: { dshHome: runtimeRoot } },
    )
  } else if (diagnosticRuntime) {
    const diagnosticSettings = prepareDiagnosticSettingsDocument()
    overlays = [
      { id: 'settings', config: { path: diagnosticSettings, watch: false } },
      { id: 'session-persistence-jsonl', config: { root: diagnosticRuntime.sessions } },
      { id: 'storage-json', config: { root: diagnosticRuntime.storages } },
      { id: 'attachment-local', config: { dshHome: diagnosticRuntime.root } },
    ]
  } else {
    overlays = patchFiles.flatMap(file => loadOverlayPatches(NAME, resolve(file)))
  }
  const bundlePatches = profile.layers.flatMap(layer => layer.patches)
  const installationPackages = new Map(resolution.entries
    .filter(entry => entry.scope === 'installation')
    .map(entry => [entry.name, entry.packageDir] as const))
  const staleLoaderQuarantine = diagnosticMode
    ? []
    : quarantineStaleInBoxLoaderEntries(bundlePatches, [...profile.patches, ...homePatches], profile.dir, (name) => {
      if (resolveProfileLoaderModule(profile.dir, name, installationPackages) === undefined) {
        throw new Error(`Unresolvable Loader module: ${name}`)
      }
    })
  const duplicateSingletonQuarantine = diagnosticMode
    ? []
    : quarantineDuplicateSingletonLoaderEntries([
      bundlePatches,
      profile.patches,
      homePatches,
      overlays,
      staleLoaderQuarantine,
    ])
  const composedOverlays = [...overlays, ...staleLoaderQuarantine, ...duplicateSingletonQuarantine]
  return {
    profile,
    resolution,
    overlayPaths: diagnosticMode ? [] : patchFiles.map(file => resolve(file)),
    startupQuarantine: [...staleLoaderQuarantine, ...duplicateSingletonQuarantine],
    bundlePatches,
    homePatches,
    overlays: composedOverlays,
    ...(diagnosticRuntime === undefined ? {} : { diagnosticRuntimeRoot: diagnosticRuntime.root }),
  }
}

/** A profile already resolved from an application's own installation. */
export interface ResolvedProfileRuntime {
  /** Profile already loaded from the application's own directory. */
  profile: Profile
  /** Absolute package.json path of the application's dsh installation. */
  installAnchor: string
}

/** Options for {@link runProfile}. */
export interface RunProfileOptions {
  /** This run's frozen environment snapshot, provided before any entry mounts. */
  environment: LaunchEnvironmentSnapshot
  /** The profile name to boot. */
  profile: string
  /** Loaded application profile; bypasses named profile initialization when supplied. */
  resolvedProfile?: ResolvedProfileRuntime | undefined
  /** Shipped template that replaces the named profile before boot. */
  fromDefaultProfile?: string | undefined
  /** `--patch` overlay paths, in argv order. */
  patchFiles: readonly string[]
  /** The invocation's inner arguments, handed to the tree through `ctx.cmdlineArgs`. */
  args: readonly string[]
  /** Start only installation-owned bundles and omit every user-owned layer. */
  diagnosticMode?: boolean
  /** Private recovery channel and storage policy from the Desktop launcher. */
  safe?: DesktopSafeLaunch
  /** Emit a stable desktop-supervisor marker when ordinary startup fails. */
  diagnosticModeOnFailure?: boolean
  /** Application-owned package runtime, scoped to plugin package operations. */
  packageManager?: ProfileContext['packageManager']
}

function startupFailurePhase(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (/pnpm|dependency|lockfile|node_modules|profile manifest/iu.test(message)) return 'preflight' as const
  // The outer boot wrapper says "plugin tree failed to load" for every
  // composition failure. Preserve the more specific Loader lifecycle stage
  // before considering that generic import wording.
  if (/failed to apply|apply loader entry/iu.test(message)) return 'apply' as const
  if (/cannot resolve|ERR_MODULE_NOT_FOUND|failed to (?:load|import)|missed the module table/iu.test(message)) {
    return 'import' as const
  }
  if (/did not activate|pending \(waiting|activation/iu.test(message)) return 'activate' as const
  return 'compose' as const
}

const LOADER_IMPORT_FAILURE = /failed to import loader entry\s+([^\s(:]+)(?:\s+\(([^)\r\n]+)\))?/giu
const LOADER_ENTRY_FAILURE = /failed to (import|apply) loader entry\s+([^\s(:]+)(?:\s+\(([^)\r\n]+)\))?/giu
const CLIENT_MODULE_UNAVAILABLE = new RegExp(
  String.raw`client-modules:\s*require\([^\r\n]+\).*?`
  + String.raw`(?:missed the module table|not a materialized module|no registered package factory)`,
  'isu',
)
const MISSING_IMPORTED_MODULE = /(?:require\(|Cannot find (?:package|module)\s+)["']([^"']+)["']/giu
const MISSING_IMPORTED_EXPORT = /The requested module\s+["']([^"']+)["']\s+does not provide an export named\s+["']([^"']+)["']/iu

function boundedLoaderToken(value: string | undefined, maxLength: number): string | undefined {
  return value === undefined || value === '' || /[\0\r\n]/u.test(value)
    ? undefined
    : value.slice(0, maxLength)
}

function startupErrorChain(error: unknown): string {
  const messages: string[] = []
  const seen = new Set<unknown>()
  const visit = (current: unknown): void => {
    if (current === undefined || seen.has(current)) return
    seen.add(current)
    if (current instanceof Error) {
      messages.push(current.message)
      if (current instanceof AggregateError) {
        for (const nested of current.errors) visit(nested)
      }
      visit(current.cause)
      return
    }
    if (typeof current === 'string') messages.push(current)
  }
  visit(error)
  return messages.join('\n')
}

function loaderEntryFailures(error: unknown): readonly {
  stage: 'import' | 'apply'
  entryId: string
  moduleName: string
}[] {
  const found = new Map<string, { stage: 'import' | 'apply'; entryId: string; moduleName: string }>()
  for (const match of startupErrorChain(error).matchAll(LOADER_ENTRY_FAILURE)) {
    const stage = match[1]
    const entryId = boundedLoaderToken(match[2], 512)
    const moduleName = boundedLoaderToken(match[3], 512)
    if ((stage !== 'import' && stage !== 'apply') || entryId === undefined || moduleName === undefined) continue
    found.set(`${stage}\0${entryId}\0${moduleName}`, { stage, entryId, moduleName })
  }
  return [...found.values()]
}

/** Identify a unique Loader-verified Typert contributor, never a name embedded in plugin prose. */
export function typertContributorFailure(error: unknown): string | undefined {
  const names = new Set<string>()
  const seen = new Set<unknown>()
  const visit = (current: unknown): void => {
    if (!(current instanceof Error) || seen.has(current)) return
    seen.add(current)
    if (current instanceof TypertContributorFailure
      && !(current.stage === 'registration' && current.cause instanceof Error
        && 'code' in current.cause && current.cause.code === 'INACTIVE_EFFECT')) {
      names.add(current.entryName)
    }
    if (current instanceof AggregateError) for (const nested of current.errors) visit(nested)
    visit(current.cause)
  }
  visit(error)
  return names.size === 1 ? [...names][0] : undefined
}

/**
 * Attribute the deepest Loader import or apply wrapper in a startup failure.
 * The recorded patch owner must still prove the owning bundle before recovery mutates
 * the Profile; the plugin's own exception text is never trusted for identity.
 * @param error - startup exception and optional cause chain.
 * @returns Stable Loader identity and lifecycle stage, when present.
 */
export function loaderEntryFailure(
  error: unknown,
): {
  readonly stage: 'import' | 'apply'
  readonly entryId: string
  readonly moduleName: string
} | undefined {
  return loaderEntryFailures(error).at(-1)
}

/**
 * Attribute the deepest synchronous Loader module-resolution failure.
 * @param error - startup exception and optional cause chain.
 * @returns the Loader identity only when the cause chain proves a missing module.
 */
export function loaderClientModuleFailure(
  error: unknown,
): {
  readonly entryId: string
  readonly moduleName: string
  readonly dependencyModule?: string
  readonly missingExport?: string
} | undefined {
  const diagnostic = startupErrorChain(error)
  if (!CLIENT_MODULE_UNAVAILABLE.test(diagnostic)
    && !/ERR_MODULE_NOT_FOUND|Cannot find (?:package|module)/iu.test(diagnostic)
    && !MISSING_IMPORTED_EXPORT.test(diagnostic)) return undefined
  const match = [...diagnostic.matchAll(LOADER_IMPORT_FAILURE)].at(-1)
  if (match?.[1] === undefined || match[2] === undefined) return undefined
  const missingExport = diagnostic.match(MISSING_IMPORTED_EXPORT)
  const dependencyModule = boundedLoaderToken(missingExport?.[1], 512)
  const missingExportName = boundedLoaderToken(missingExport?.[2], 256)
  if (missingExport !== null && (dependencyModule === undefined || missingExportName === undefined)) return undefined
  return {
    entryId: match[1],
    moduleName: match[2],
    ...(dependencyModule === undefined ? {} : { dependencyModule }),
    ...(missingExportName === undefined ? {} : { missingExport: missingExportName }),
  }
}

function loaderMissingDependency(error: unknown, loaderModule: string): string | undefined {
  const diagnostic = startupErrorChain(error)
  const candidates = [...diagnostic.matchAll(MISSING_IMPORTED_MODULE)]
    .map(match => match[1])
    .filter((value): value is string => value !== undefined && value !== loaderModule)
  return candidates.at(-1)
}

function deduplicateStartupIssues(issues: readonly ProfileDiagnostic[]): ProfileDiagnostic[] {
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const key = `${issue.code}\0${issue.attribution?.rootPackage ?? ''}\0${issue.attribution?.entryId ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Decide whether a failed normal Profile can improve by omitting user-owned layers. */
export function isDeterministicDiagnosticModeFailure(issue: ProfileDiagnostic): boolean {
  return issue.code !== 'pnpm.network'
    && issue.code !== 'pnpm.registry-auth'
    && issue.code !== 'pnpm.minimum-release-age'
    && issue.code !== 'profile.unknown'
    && issue.code !== 'runtime.launch-invalid'
}

function configuredExternalBundles(profile: string): string[] {
  try {
    const profileDir = resolveProfileDir(profile)
    const configured = readProfileManifest(NAME, profileDir).dsh?.profile?.bundles ?? []
    const installationOwned = new Set<string>(Object.hasOwn(PROFILE_TEMPLATES, profile)
      ? PROFILE_TEMPLATES[profile as keyof typeof PROFILE_TEMPLATES].bundles : DEFAULT_PROFILE_BUNDLES)
    return configured.filter(bundle => !installationOwned.has(bundle))
  } catch {
    return []
  }
}

/**
 * Render a profile name as an RFC 9110 `User-Agent` product version: bytes outside `tchar`, and `%`, are percent-encoded,
 * so spaces, `/`, and non-ASCII names stay readable and reversible.
 * @param name - the booted profile name.
 * @returns the encoded name.
 */
export function userAgentProfile(name: string): string {
  // encodeURIComponent leaves only `(` and `)` outside tchar.
  return encodeURIComponent(name).replace(/[()]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
}

/**
 * Boot one profile invocation end to end and leave process lifetime to the
 * mounted plugins (or to a one-shot runner the composition mounts).
 * @param options - environment snapshot, profile name, overlays, and the booted app's own arguments.
 * @returns the settled root context and the shutdown controller.
 */
async function runProfileAttempt(options: RunProfileOptions): Promise<{ ctx: Context; shutdown: ProcessShutdown }> {
  const diagnosticMode = options.diagnosticMode === true
  const profileDir = resolveProfileDir(options.profile)
  const hasManifest = existsSync(join(profileDir, 'package.json'))
  const deferPackageRepair = !diagnosticMode && options.profile === 'web' && options.resolvedProfile === undefined
    && options.environment.getFrom('DSH_DESKTOP_APPLICATION_VERSION', ['process']) !== undefined && hasManifest
    && hasUnavailableProfileArchives(profileDir, readProfileManifest(NAME, profileDir))
  if (!diagnosticMode && options.resolvedProfile === undefined && hasManifest && !deferPackageRepair) {
    const dependencyHealth = repairProfileDependencies({
      binName: NAME,
      profile: options.profile,
      installAnchor: INSTALL_ANCHOR,
      runPackageManager: args => runProfilePackageManager(profileDir, args),
    })
    if (dependencyHealth.status === 'failed') {
      throw new Error(
        `${NAME}: profile ${options.profile} has unresolved shared Host dependency conflicts: `
        + (dependencyHealth.diagnostic ?? JSON.stringify(dependencyHealth.conflicts)),
      )
    }
    if (dependencyHealth.status === 'repaired' || dependencyHealth.status === 'quarantined') {
      process.stderr.write(`${NAME}: profile dependency health ${JSON.stringify(dependencyHealth)}\n`)
    }
  }
  // Before the first plugin mounts and before anything can issue a request: Node's fetch ignores the
  // proxy environment on its own, so every profile would otherwise connect directly. Resolving from
  // the launcher's snapshot — not `process.env` — is what lets a proxy declared in a `.env` layer
  // work, which the NODE_USE_ENV_PROXY flag cannot do because Node samples the environment at start.
  const disposeProxy = await installProxyFromEnvironment(
    options.environment,
    (message) => { process.stderr.write(`${NAME}: ${message}\n`) },
  )

  let composed: ComposedProfile
  const safe = diagnosticMode && options.profile === 'web' ? options.safe : undefined
  let runtimeRoot: string | undefined
  try {
    if (safe) runtimeRoot = prepareDiagnosticRuntimeDirectories().root
    composed = await composeProfile(
      options.profile,
      options.patchFiles,
      diagnosticMode,
      options.fromDefaultProfile,
      options.resolvedProfile,
      safe,
      runtimeRoot,
    )
  } catch (error) {
    if (runtimeRoot) rmSync(runtimeRoot, { recursive: true, force: true })
    await disposeProxy()
    throw error
  }
  const app: { current?: Context } = {}
  const appReady = createAppReady()
  let disposal: Promise<void> | undefined
  const dispose = (): Promise<void> => disposal ??= (async () => {
    const failures: unknown[] = []
    const releases: Array<() => Promise<void>> = [
      async () => { await app.current?.fiber.dispose() },
      disposeProxy,
      () => {
        if (runtimeRoot) rmSync(runtimeRoot, { recursive: true, force: true })
        if (composed.diagnosticRuntimeRoot !== undefined) {
          rmSync(composed.diagnosticRuntimeRoot, { recursive: true, force: true })
        }
        return Promise.resolve()
      },
    ]
    for (const release of releases) {
      try { await release() } catch (error) { failures.push(error) }
    }
    if (failures.length === 1) throw failures[0]
    if (failures.length > 1) throw new AggregateError(failures, 'dsh: profile cleanup failed')
  })()
  const shutdown = createProcessShutdown(dispose)
  const signalShutdown = new AbortController()
  const interrupt = (code: number): void => {
    signalShutdown.abort()
    shutdown.interrupt(code)
  }
  // Signals own teardown throughout the startup window, not only after boot()
  // settles: an inserted provider can publish before sibling rows finish mounting.
  // SIGTERM is a supervisor's ordinary stop request and exits 0 on every
  // surface — the launcher does not know whether the app considered its work
  // complete; SIGINT is a user interrupt and reports 130.
  process.on('SIGTERM', () => { interrupt(0) })
  process.on('SIGINT', () => { interrupt(130) })
  installFailLoud(NAME, process, async () => {
    await app.current?.fiber.dispose()
  })

  const rootConfig = join(composed.profile.dir, PROFILE_ROOT_FILENAME)
  const profileContext: ProfileContext = {
    name: options.profile, runtimeVersion: getDshRuntimeVersion(),
    ...(options.packageManager === undefined ? {} : { packageManager: options.packageManager }),
    dir: composed.profile.dir,
    patchPath: composed.profile.patchPath,
    installAnchor: options.resolvedProfile?.installAnchor ?? INSTALL_ANCHOR,
    startedBundles: composed.profile.layers.map(layer => layer.packageName),
    cwd: process.cwd(),
    home: runtimeRoot ?? resolveDshHome(),
    overlayPaths: composed.overlayPaths,
    telemetryDisabledEnv: process.env.DSH_TELEMETRY_DISABLED, telemetryModeEnv: process.env.DSH_TELEMETRY_MODE,
    projectPatches: patches => safe
      ? [...patches, ...structuredClone(composed.overlays)]
      : withDesktopCodexProxy([...patches, ...composed.startupQuarantine], process.env),
  }
  let ctx: Context
  try {
    const initialPatches = diagnosticMode
      ? structuredClone(allPatches(composed))
      : readProfilePatches(NAME, profileContext, composed.profile, console.warn)
    ctx = await boot(NAME, rootConfig, initialPatches, async (hostCtx) => {
      app.current = hostCtx
      hostCtx.provide('profileContext', profileContext)
      if (safe) (await import('./desktop-safe-mode.ts')).installDesktopRepairTool(hostCtx, safe)
      // Before any config-tree entry mounts, so plugins resolve all launch-time
      // environment values from the same immutable launch-environment snapshot.
      hostCtx.provide(DSH_LAUNCH_ENVIRONMENT_KEY, options.environment)
      await hostCtx.plugin(PluginPackages, {
        resolution: composed.resolution,
      })
      // The command line and bounded exit request are launcher facts available
      // to every app plugin that injects the argument snapshot.
      provideCmdline(hostCtx, {
        args: options.args,
        exit: code => void shutdown.shutdown(code),
        ready: appReady.service,
      })
    }, diagnosticMode ? diagnosticProfileModuleBaseUrl(composed.profile.dir) : undefined)
  } catch (error) {
    try { await dispose() } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'dsh: profile startup and cleanup failed')
    }
    throw error
  }
  app.current = ctx
  if (diagnosticMode) {
    const current = readProfileDiagnosticReport(options.profile)
    const enteredAt = new Date().toISOString()
    writeProfileDiagnosticReport(createProfileDiagnosticReport(
      options.profile,
      current?.issues ?? [],
      {
        diagnosticMode: {
          enteredAt,
          skippedBundles: configuredExternalBundles(options.profile),
          skippedUserLayers: true,
          skippedUserSettings: true,
          skippedUserSessions: safe?.isolated ?? true,
          skippedUserStorage: safe?.isolated ?? true,
        },
      },
    ))
    process.stderr.write(`${NAME}: diagnostic mode active for profile ${JSON.stringify(options.profile)}\n`)
  }
  if (!signalShutdown.signal.aborted
    && ctx.fiber.state === FiberState.ACTIVE
    && ctx.get('loader') !== undefined) {
    appReady.commit()
  }
  return { ctx, shutdown }
}

/**
 * Boot one Profile and retain a structured failure for desktop diagnostic recovery.
 * @param options - Profile composition, application arguments, and optional recovery policy.
 * @returns Settled root context and shutdown controller.
 */
export async function runProfile(options: RunProfileOptions): Promise<{ ctx: Context; shutdown: ProcessShutdown }> {
  // Model providers see which profile sent a request.
  process.env.DSH_USER_AGENT_SUFFIX = `dsh-profile/${userAgentProfile(options.profile)}`
  try {
    return await runProfileAttempt(options)
  } catch (error) {
    const entryFailures = options.diagnosticMode === true ? [] : loaderEntryFailures(error)
    const entryFailure = entryFailures.at(-1)
    const loaderFailure = options.diagnosticMode === true ? undefined : loaderClientModuleFailure(error)
    const typertFailure = options.diagnosticMode === true ? undefined : typertContributorFailure(error)
    let ownedFailure: UnresolvableProfileBundleEntry | undefined
    let ownedEntry: ProfileBundleEntryOwnership | undefined
    try {
      const healthOptions = {
        binName: NAME,
        profile: options.profile,
        installAnchor: INSTALL_ANCHOR,
      }
      ownedFailure = loaderFailure === undefined ? undefined : inspectUnresolvableProfileBundleEntries(healthOptions)
        .find(failure => failure.entryId === loaderFailure.entryId && failure.moduleName === loaderFailure.moduleName)
      const attributable = loaderFailure ?? entryFailure
      if (ownedFailure === undefined && attributable !== undefined) {
        const owner = inspectProfileBundleEntryOwnership(
          healthOptions,
          attributable.entryId,
          attributable.moduleName,
        )
        ownedEntry = owner
        const missingModule = loaderFailure === undefined
          ? undefined
          : loaderMissingDependency(error, loaderFailure.moduleName)
        if (owner !== undefined && loaderFailure !== undefined && missingModule !== undefined) {
          ownedFailure = {
            ...owner,
            failureKind: 'loader-dependency',
            missingModule,
            importerPackage: loaderFailure.moduleName,
          }
        } else if (owner !== undefined && loaderFailure !== undefined
          && loaderFailure.dependencyModule !== undefined
          && loaderFailure.missingExport !== undefined) {
          ownedFailure = {
            ...owner,
            failureKind: 'loader-dependency',
            missingModule: loaderFailure.dependencyModule,
            importerPackage: loaderFailure.moduleName,
          }
        }
      }
      const ownerships = entryFailures
        .map(failure => inspectProfileBundleEntryOwnership(
          healthOptions,
          failure.entryId,
          failure.moduleName,
        ))
        .filter((owner): owner is ProfileBundleEntryOwnership => owner !== undefined)
      const owners = new Set(ownerships.map(owner => owner.rootPackage))
      if (owners.size === 1) {
        ownedEntry = ownerships.find(owner => (
          owner.entryId === loaderFailure?.entryId && owner.moduleName === loaderFailure.moduleName
        )) ?? ownerships.at(-1)
      } else if (owners.size > 1) {
        // Several external bundles failed in the same Loader aggregate. There
        // is no unique responsibility, so automatic startup quarantine must
        // fail closed instead of choosing one by error ordering.
        ownedEntry = undefined
        ownedFailure = undefined
      }
    } catch {
      ownedFailure = undefined
      ownedEntry = undefined
    }
    const typertExternalBundle = typertFailure !== undefined
      && configuredExternalBundles(options.profile).includes(typertFailure)
      ? typertFailure
      : undefined
    const loaderExternalBundle = ownedFailure?.rootPackage ?? ownedEntry?.rootPackage ?? (
      loaderFailure !== undefined
        && loaderFailure.missingExport === undefined
        && configuredExternalBundles(options.profile).includes(loaderFailure.moduleName)
        ? loaderFailure.moduleName
        : undefined
    )
    // A second, different proven owner makes automatic mutation ambiguous.
    const externalBundle = loaderExternalBundle !== undefined && typertExternalBundle !== undefined
      && loaderExternalBundle !== typertExternalBundle
      ? undefined
      : loaderExternalBundle ?? typertExternalBundle
    const issueValue = ownedFailure?.failureKind === 'loader-dependency'
      ? new Error(
        loaderFailure?.missingExport === undefined
          ? `loader dependency unavailable: Loader module ${ownedFailure.moduleName} imports unavailable dependency ${ownedFailure.missingModule ?? '<unknown>'}`
          : `loader dependency unavailable: Loader module ${ownedFailure.moduleName} expects export ${loaderFailure.missingExport} from ${ownedFailure.missingModule ?? '<unknown>'}, but the installed dependency does not provide it`,
        { cause: error instanceof Error ? error : undefined },
      )
      : typertExternalBundle === undefined
        ? error
        : new Error('typert-loader activation failed for an installed contributor', { cause: error instanceof Error ? error : undefined })
    const issue = classifyProfileDiagnostic({
      source: options.diagnosticMode === true ? 'runtime' : 'profile',
      phase: startupFailurePhase(error),
      value: issueValue,
      home: resolveDshHome(),
      ...(entryFailure === undefined && typertExternalBundle === undefined
        ? {}
        : {
          attribution: {
            ...(typertExternalBundle !== undefined
              ? { moduleName: typertExternalBundle }
              : entryFailure === undefined ? {} : { entryId: entryFailure.entryId, moduleName: entryFailure.moduleName }),
            ...(ownedFailure?.missingModule === undefined ? {} : { missingModule: ownedFailure.missingModule }),
            ...(loaderFailure?.missingExport === undefined ? {} : { missingExport: loaderFailure.missingExport }),
            ...(ownedFailure?.importerPackage === undefined ? {} : { importerPackage: ownedFailure.importerPackage }),
            ...(ownedFailure === undefined ? {} : { configKind: 'profile-patch' as const }),
            ...(externalBundle === undefined ? {} : { rootPackage: externalBundle }),
          },
        }),
    })
    let quarantined = false
    const pendingActivation = existsSync(join(resolveDshHome(), 'plugin-transactions', options.profile, 'pending.json'))
    if (options.diagnosticModeOnFailure === true && externalBundle !== undefined && !pendingActivation) {
      const profileDir = resolveProfileDir(options.profile)
      let release: (() => void) | undefined
      try {
        release = acquireProfilePluginMutationLock({ profile: options.profile, waitMs: 0, operationKind: 'startup-quarantine' })
      } catch {
        // The original Loader incident remains primary; a concurrent writer
        // owns recovery, so startup must not mutate its Profile underneath it.
        process.stderr.write(`${NAME}: startup quarantine deferred because the Profile mutation lock is unavailable\n`)
      }
      if (release !== undefined) {
        let snapshot: ReturnType<typeof createProfilePluginSnapshot> | undefined
        try {
          snapshot = createProfilePluginSnapshot({ profile: options.profile, kind: 'automatic', trigger: 'diagnostic-repair' })
          const outcome = quarantineProfilePluginAfterLoadFailure({
            binName: NAME,
            profile: options.profile,
            installAnchor: INSTALL_ANCHOR,
            runPackageManager: args => runProfilePackageManager(profileDir, args),
          }, externalBundle, issue, typertExternalBundle !== undefined || loaderFailure === undefined
            ? 'loader-lifecycle-failed'
            : ownedFailure === undefined
              ? 'client-module-unavailable'
              : ownedFailure.failureKind === 'loader-dependency'
                ? 'loader-dependency-unavailable'
                : 'loader-module-unresolvable')
          quarantined = outcome.status === 'quarantined'
        } catch {
          // Retain the original classified Loader incident when backup or repair fails.
          process.stderr.write(`${NAME}: startup quarantine could not retain a safety point or complete repair; original incident retained\n`)
        } finally {
          try {
            if (snapshot !== undefined) finalizeProfilePluginSnapshot({
              profile: options.profile, snapshotId: snapshot.snapshotId, preserveIfUnchanged: snapshot.deduplicated === true,
            })
          } catch {
            // Snapshot cleanup must not replace the original startup incident.
            process.stderr.write(`${NAME}: startup quarantine snapshot cleanup deferred\n`)
          } finally { release() }
        }
      }
      if (quarantined) {
        process.stderr.write(`${NAME}: quarantined startup-incompatible plugin ${JSON.stringify({
          schema: 'dsh/profile-diagnostic/v2',
          packageName: externalBundle,
          entryId: entryFailure?.entryId,
          code: issue.code,
        })}\n`)
      }
    }
    let previous: readonly ProfileDiagnostic[] = []
    try {
      previous = readProfileDiagnosticReport(options.profile)?.issues ?? []
    } catch {
      // The fresh report below replaces an unreadable diagnostic file; user Profile data is untouched.
    }
    if (!quarantined) {
      writeProfileDiagnosticReport(createProfileDiagnosticReport(
        options.profile,
        deduplicateStartupIssues([...previous, issue]),
      ))
    }
    if (!quarantined
      && options.diagnosticMode !== true
      && options.diagnosticModeOnFailure === true
      && isDeterministicDiagnosticModeFailure(issue)) {
      process.stderr.write(`${NAME}: profile diagnostic mode eligible ${JSON.stringify({
        schema: 'dsh/profile-diagnostic/v2',
        code: issue.code,
      })}\n`)
    }
    throw error
  }
}
