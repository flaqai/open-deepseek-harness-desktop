/** Host plugin inventory and controlled profile-plugin installation. */

import { randomUUID } from 'node:crypto'
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { extname, join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import type { Context, FiberState } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import {
  getDshRuntimeVersion,
  approveQuarantinedProfilePluginHostVersion,
  clearLastProfileRepairReport,
  clearQuarantinedProfilePlugin,
  classifyProfileDiagnostic,
  inspectProfileImmutableAgentInputMutation,
  inspectProfileLegacySessionApi,
  profileDiagnosticRuleCatalog,
  listQuarantinedProfilePlugins,
  reconcileRestoredQuarantinedProfilePlugins,
  readLastProfileRepairReport,
  readProfileDiagnosticReport,
  uninstallQuarantinedProfilePlugin,
  type ProfileDependencyConflict,
  type ProfileRepairReport,
  type QuarantinedProfilePlugin,
  type ProfileDiagnostic,
  type ProfileDiagnosticReport,
  type RuntimeResolution,
} from '@deepseek-ai/dsh-app-boot'
import type { SubprocessHandle } from '@deepseek-ai/dsh-subprocess'
import * as ToolSubagent from '@deepseek-ai/dsh-tool-subagent'
// Type-only: the optional agent-preset roster resolved through `ctx.get`.
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol'
// Typert-generated ./typert and ./remote artifacts import Zod at runtime.
import type {} from 'zod'
import type { PluginLocalizedMeta } from '@deepseek-ai/dsh-package-manifest'
import type {
  AgentPresetPluginGroup,
  PluginEntryId,
  PluginDoctorId,
  PluginDoctorRequest,
  PluginDoctorSnapshot,
  PluginBuildApprovalRequest,
  PluginDiagnosticBuildApprovalRequest,
  PluginClientLoadFailureRequest,
  PluginClientLoadRecoveryResult,
  PluginDiagnosticExport,
  PluginFiberPhase,
  PluginInventoryEntry,
  PluginInventorySnapshot,
  QuarantineNoticeItem,
  PluginInstallId,
  PluginInstallOutputRead,
  PluginInstallOutputRequest,
  PluginInstallRequest,
  PluginInstallSnapshot,
  PluginQuarantineRequest,
  PluginRepairNoticeRequest,
  PluginUninstallRequest,
  ExternalToolsSnapshot,
  ExternalToolId,
  ExternalToolToggleRequest,
  ExperimentalCapabilityRecipe,
} from './types.ts'
import { InstallProgressTracker } from './install-progress.ts'

export type * from './types.ts'

/**
 * Brand an existing Loader-tree entry id at the owning boundary.
 * @param value - Raw Loader-tree entry id.
 * @returns the branded entry id used by the inventory protocol.
 */
export function pluginEntryId(value: string): PluginEntryId {
  return value as PluginEntryId
}

/** Runtime mirror: FiberState is a cross-package const enum. */
const FIBER_STATE = {
  PENDING: 0 as FiberState.PENDING,
  LOADING: 1 as FiberState.LOADING,
  ACTIVE: 2 as FiberState.ACTIVE,
  FAILED: 3 as FiberState.FAILED,
  DISPOSED: 4 as FiberState.DISPOSED,
  UNLOADING: 5 as FiberState.UNLOADING,
} as const

/** Complete public projection of Cordis Fiber states. */
const FIBER_PHASE = {
  [FIBER_STATE.PENDING]: 'pending',
  [FIBER_STATE.LOADING]: 'loading',
  [FIBER_STATE.ACTIVE]: 'active',
  [FIBER_STATE.FAILED]: 'failed',
  [FIBER_STATE.DISPOSED]: null,
  [FIBER_STATE.UNLOADING]: 'unloading',
} as const satisfies Record<FiberState, PluginFiberPhase>

type LoaderPluginInventory = Pick<
  PluginInventorySnapshot,
  'entries' | 'agentPresets' | 'managementAvailable'
>

/**
 * Read the loader-facing portion of the inventory for the shared profile
 * manager. The diagnostic gateway below remains the owner of retained repair,
 * quarantine, and dependency-health projections.
 * @param ctx - Active Host context that owns the Loader and optional preset roster.
 * @param metaOf - Metadata reader for installed plugins.
 * @returns the current Loader entries plus available preset and management metadata.
 */
export async function readPluginInventory(
  ctx: Context,
  metaOf: (specifier: string, parentURL: string) => PluginLocalizedMeta | undefined =
    (specifier, parentURL) => ctx.get('pluginPackages')?.metaOf(specifier, parentURL),
): Promise<LoaderPluginInventory> {
  const entries: PluginInventoryEntry[] = []
  for (const entry of ctx.loader.entries()) {
    if (entry.options.group) continue
    const base = entry.parent.tree.ctx.baseUrl
    const meta = base === undefined ? undefined : metaOf(entry.options.name, base)
    const fiber = entry.fiber
    const fiberPhase = fiber === undefined ? null : FIBER_PHASE[fiber.state]
    let diagnostic: string | undefined
    if (fiber !== undefined && fiberPhase === 'failed') {
      try { await fiber.await() } catch (error) { diagnostic = error instanceof Error ? error.message : String(error) }
    }
    entries.push({
      entryId: pluginEntryId(entry.id),
      moduleName: entry.options.name,
      enabled: !entry.disabled,
      fiberPhase,
      ...diagnostic === undefined ? {} : { diagnostic },
      ...meta === undefined ? {} : { meta },
    })
  }
  const presets = ctx.get('agentPresets')
  const management = ctx.get('pluginManager') === undefined ? {} : { managementAvailable: true as const }
  if (presets === undefined) return { entries, ...management }
  const agentPresets: AgentPresetPluginGroup[] = (await presets.compositionInventory()).map(
    composition => ({
      ...composition,
      rows: composition.rows.map(({ fiberState, ...row }) => {
        const meta = ctx.baseUrl === undefined ? undefined : metaOf(row.moduleName, ctx.baseUrl)
        return {
          ...row,
          fiberPhase: fiberState === undefined ? null : FIBER_PHASE[fiberState],
          ...meta === undefined ? {} : { meta },
        }
      }),
    }),
  )
  return { entries, agentPresets, ...management }
}

/** Default cap for each collected package-manager stream. */
const DEFAULT_INSTALL_OUTPUT_MAX_BYTES = 64 * 1024

/** Default grace before a cancelled installer process is killed. */
const DEFAULT_INSTALL_TERMINATION_GRACE_MS = 3_000

/** Profile plugin-installer resource policy. */
export interface Config {
  /** Maximum retained bytes for each installer output stream. */
  installOutputMaxBytes?: number
  /** Process-tree termination grace used during Host teardown. */
  installTerminationGraceMs?: number
  /** Profile whose dependency health is projected to clients. */
  profile?: string
}

/** Mutable job record kept behind immutable Remote snapshots. */
interface InstallJob {
  snapshot: PluginInstallSnapshot
  target: string
  readonly progress: InstallProgressTracker
  handle?: SubprocessHandle
  completion?: Promise<void>
  requestedControl?: 'pause' | 'cancel'
  progressFile?: string
  steps: readonly {
    readonly args: readonly string[]
    readonly acceptedExitCodes?: readonly number[]
  }[]
  quarantineId?: string
}

const INSTALL_PROGRESS_DIRECTORY = '.desktop-install-progress'
const INSTALL_PROGRESS_MAX_AGE_MS = 24 * 60 * 60 * 1000
const INSTALL_PROGRESS_FILE = /^[0-9a-f-]{36}\.ndjson$/u

function progressDirectory(environment: NodeJS.ProcessEnv = process.env): string | undefined {
  const home = environment.DSH_HOME?.trim()
  return home === undefined || home === '' ? undefined : join(home, INSTALL_PROGRESS_DIRECTORY)
}

function ensureProgressDirectory(environment: NodeJS.ProcessEnv = process.env): string | undefined {
  const directory = progressDirectory(environment)
  if (directory === undefined) return undefined
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const metadata = lstatSync(directory)
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) {
    throw new Error('pluginInventory: install progress directory is not a real directory')
  }
  return directory
}

function createProgressFile(installId: PluginInstallId): string | undefined {
  try {
    const directory = ensureProgressDirectory()
    if (directory === undefined) return undefined
    const path = join(directory, `${String(installId)}.ndjson`)
    writeFileSync(path, '', { flag: 'wx', mode: 0o600 })
    return path
  } catch {
    // Progress observation is optional and must never block the guarded install.
    return undefined
  }
}

function cleanupStaleProgressFiles(now = Date.now()): void {
  const directory = progressDirectory()
  if (directory === undefined) return
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return
  }
  for (const name of names) {
    if (!INSTALL_PROGRESS_FILE.test(name)) continue
    const path = join(directory, name)
    try {
      const metadata = lstatSync(path)
      if (metadata.isFile() && !metadata.isSymbolicLink()
        && now - metadata.mtimeMs > INSTALL_PROGRESS_MAX_AGE_MS) unlinkSync(path)
    } catch {
      // Another installer or cleanup pass may have removed the exact file.
    }
  }
}

const CLIENT_LOADER_ENTRY_ID = /^[A-Za-z0-9._~-]{1,128}$/u
const CLIENT_MODULE_REQUEST = /^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)(?:\/[a-z0-9._~/-]+)?$/iu

/** Mutable doctor process retained until the client finishes polling it. */
interface DoctorJob {
  snapshot: PluginDoctorSnapshot
  target: string
  repair: boolean
}

/** Brand one generated installation id. */
function pluginInstallId(value: string): PluginInstallId {
  return value as PluginInstallId
}

/** Brand one generated dependency-doctor id. */
function pluginDoctorId(value: string): PluginDoctorId {
  return value as PluginDoctorId
}

/** npm registry package specifier accepted by the installer Remote. */
const REGISTRY_PACKAGE_SPEC = /^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)(?:@[a-z0-9][a-z0-9._+~-]*)?$/iu
const REGISTRY_PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*|[a-z0-9][a-z0-9._-]*)$/iu
const QUARANTINE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu
const REPAIR_REPORT_PREFIX = 'dsh: profile dependency health '

const EXPERIMENTAL_CAPABILITY_RECIPES = {
  'browser-use-playwright-visible': {
    packageSpec: '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp@0.3.0-rc.2',
    dependencies: ['@deepseek-ai/dsh-browser-use@0.3.0-rc.2'],
  },
  'browser-use-devtools-visible': {
    packageSpec: '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp@0.3.0-rc.2',
    dependencies: ['@deepseek-ai/dsh-browser-use@0.3.0-rc.2'],
  },
  'computer-use-native': {
    packageSpec: '@deepseek-ai/dsh-experimental-computer-use-cua-driver-native@0.3.0-rc.2',
    dependencies: ['@deepseek-ai/dsh-computer-use@0.3.0-rc.2'],
  },
  'computer-use-mcp': {
    packageSpec: '@deepseek-ai/dsh-experimental-computer-use-cua-driver-mcp@0.3.0-rc.2',
    dependencies: ['@deepseek-ai/dsh-computer-use@0.3.0-rc.2'],
  },
} as const satisfies Record<ExperimentalCapabilityRecipe, {
  readonly packageSpec: string
  readonly dependencies: readonly string[]
}>

/**
 * Product-specific tool bindings kept out of the generic preset package.
 * Every call uses tool-subagent's managed activation lifecycle; external
 * backends own their models and do not support local child model selection.
 */
const EXTERNAL_TOOL_CONFIGS = {
  codex: {
    provider: 'codex',
    toolName: 'subagent_codex',
    usageHint: 'Codex is connected through the subagent_codex tool. When the user asks to use Codex or asks for work to be done in Codex, call subagent_codex instead of searching for or invoking a Codex CLI through shell tools.',
    modelSelection: false,
    maxDepth: 'provider-managed',
  },
  'claude-code': {
    provider: 'claude-code',
    toolName: 'subagent_claude_code',
    usageHint: 'Claude Code is connected through the subagent_claude_code tool. When the user asks to use Claude Code or asks for work to be done in Claude Code, call subagent_claude_code instead of searching for or invoking a Claude CLI through shell tools.',
    modelSelection: false,
    maxDepth: 'provider-managed',
  },
} as const satisfies Record<ExternalToolId, ToolSubagent.Config>

/** Reject paths, URLs, flags, and shell text at the Host wire boundary. */
function validateInstallRequest(request: PluginInstallRequest): void {
  if (request.browserEndpoint !== undefined) {
    const endpoint = new URL(request.browserEndpoint)
    if (!request.experimentalCapability?.startsWith('browser-use-') || !['http:', 'https:', 'ws:', 'wss:'].includes(endpoint.protocol)
      || endpoint.username || endpoint.password || /\s/u.test(request.browserEndpoint)) throw new TypeError('pluginInventory: invalid browser endpoint')
  }
  validateProfile(request.profile)
  if (!REGISTRY_PACKAGE_SPEC.test(request.packageSpec)) {
    throw new TypeError(`pluginInventory: invalid registry package spec ${JSON.stringify(request.packageSpec)}`)
  }
  if (request.experimentalCapability !== undefined) {
    const recipe = (EXPERIMENTAL_CAPABILITY_RECIPES as Partial<Record<string, {
      readonly packageSpec: string
      readonly dependencies: readonly string[]
    }>>)[request.experimentalCapability]
    if (recipe === undefined || request.profile !== 'web' || recipe.packageSpec !== request.packageSpec) {
      throw new TypeError('pluginInventory: invalid experimental capability install request')
    }
  }
}

function validateProfile(profile: string): void {
  if (profile === '' || profile === '.' || profile === '..'
    || profile === 'node_modules' || profile.includes('/') || profile.includes('\\')) {
    throw new TypeError(`pluginInventory: invalid profile ${JSON.stringify(profile)}`)
  }
}

function validateUninstallRequest(request: PluginUninstallRequest): void {
  validateProfile(request.profile)
  if (!REGISTRY_PACKAGE_NAME.test(request.packageName)) {
    throw new TypeError(`pluginInventory: invalid registry package name ${JSON.stringify(request.packageName)}`)
  }
}

function validateQuarantineId(quarantineId: string): void {
  if (!QUARANTINE_ID.test(quarantineId)) {
    throw new TypeError(`pluginInventory: invalid quarantine id ${JSON.stringify(quarantineId)}`)
  }
}

function retryPackageSpec(record: QuarantinedProfilePlugin): string {
  if (!REGISTRY_PACKAGE_NAME.test(record.packageName)) {
    throw new TypeError(`pluginInventory: invalid quarantined package name ${JSON.stringify(record.packageName)}`)
  }
  if (record.packageSpec === '' || /[\0\r\n]/u.test(record.packageSpec)) {
    throw new TypeError('pluginInventory: invalid quarantined package spec')
  }
  return record.packageSpec
}

function projectConflict(conflict: ProfileDependencyConflict) {
  return {
    rootPackage: conflict.rootPackage,
    dependencyChain: conflict.dependencyChain,
    dependency: conflict.dependency,
    declaredRange: conflict.declaredRange,
    declaredIn: conflict.declaredIn,
    hostVersion: conflict.hostVersion,
    compatible: conflict.compatible,
  }
}

function projectQuarantine(record: QuarantinedProfilePlugin) {
  return {
    quarantineId: record.quarantineId,
    profile: record.profile,
    packageName: record.packageName,
    packageSpec: record.packageSpec,
    ...(record.installedVersion === undefined ? {} : { installedVersion: record.installedVersion }),
    quarantinedAt: record.quarantinedAt,
    reason: record.reason,
    ...(record.hostCompatibility === undefined
      ? {}
      : {
        hostCompatibility: {
          hostVersion: record.hostCompatibility.hostVersion,
          supportedHostVersions: record.hostCompatibility.supportedHostVersions,
          ...(record.hostCompatibility.recommendedHostVersion === undefined
            ? {}
            : { recommendedHostVersion: record.hostCompatibility.recommendedHostVersion }),
          ...(record.hostCompatibility.previewTag === undefined
            ? {}
            : { previewTag: record.hostCompatibility.previewTag }),
        },
      }),
    ...(record.buildApprovalKey === undefined ? {} : { buildApprovalKey: record.buildApprovalKey }),
    conflicts: record.conflicts.map(projectConflict),
  }
}

function readCurrentDiagnostics(profile: string): ProfileDiagnosticReport | undefined {
  try {
    return readProfileDiagnosticReport(profile)
  } catch (error) {
    return {
      schema: 'dsh/profile-diagnostic/v2',
      profile,
      generatedAt: new Date().toISOString(),
      status: 'issues',
      issues: [classifyProfileDiagnostic({
        source: 'config',
        phase: 'preflight',
        value: error,
      })],
    }
  }
}

function liveLoaderDiagnostic(entry: {
  readonly id: string
  readonly options: { readonly name: string }
  readonly fiber?: { readonly state: FiberState; readonly inject: Record<string, unknown>; readonly ctx: Context }
}): ProfileDiagnostic | undefined {
  if (entry.fiber?.state !== FIBER_STATE.FAILED && entry.fiber?.state !== FIBER_STATE.PENDING) return undefined
  const attribution = { entryId: entry.id, moduleName: entry.options.name }
  if (entry.fiber.state === FIBER_STATE.PENDING) {
    const missing = Object.keys(entry.fiber.inject).filter(service => entry.fiber?.ctx.get(service) === undefined)
    return classifyProfileDiagnostic({
      source: 'loader',
      phase: 'activate',
      attribution,
      value: `${entry.options.name}: pending (waiting for services: ${missing.join(', ') || 'unknown'})`,
    })
  }
  return classifyProfileDiagnostic({
    source: 'loader',
    phase: 'activate',
    attribution,
    value: `${entry.options.name}: activation failed`,
  })
}

/** Remove local filesystem paths from one core doctor report. */
function projectDoctorReport(report: ProfileRepairReport) {
  return {
    schema: report.schema,
    diagnosticSchema: report.diagnosticSchema ?? 'dsh/profile-diagnostic/v2' as const,
    profile: report.profile,
    status: report.status,
    conflicts: report.conflicts.map(projectConflict),
    orphanedBundles: (report.orphanedBundles ?? []).map(bundle => ({
      profile: bundle.profile,
      packageName: bundle.packageName,
      bundleIndex: bundle.bundleIndex,
      ...(bundle.installedVersion === undefined ? {} : { installedVersion: bundle.installedVersion }),
    })),
    quarantined: report.quarantined.map(projectQuarantine),
    issues: report.issues ?? [],
    ...(report.diagnostic === undefined ? {} : { diagnostic: report.diagnostic }),
  }
}

function parseRepairReport(diagnostic: string): ProfileRepairReport | undefined {
  try {
    const value = JSON.parse(diagnostic.trim()) as Partial<ProfileRepairReport>
    if (value.schema === 'dsh/profile-dependency-repair/v1') return value as ProfileRepairReport
  } catch {
    // Install and update commands mix the structured one-line report with pnpm output below.
  }
  for (const line of diagnostic.split('\n')) {
    const offset = line.indexOf(REPAIR_REPORT_PREFIX)
    if (offset < 0) continue
    try {
      const value = JSON.parse(line.slice(offset + REPAIR_REPORT_PREFIX.length)) as Partial<ProfileRepairReport>
      if (value.schema === 'dsh/profile-dependency-repair/v1') {
        return value as ProfileRepairReport
      }
    } catch {
      // A third-party package-manager line can contain the prefix; only complete product JSON is authoritative.
    }
  }
}

/**
 * Reconstruct the current dsh launcher without forwarding unrelated Node
 * debugging flags. Source runs retain only their active TypeScript import
 * hook; built runs execute the JavaScript entry directly.
 */
function dshLauncherArgv(): readonly string[] {
  const entry = process.argv[1]
  if (entry === undefined || entry === '') throw new Error('pluginInventory: dsh launcher entry is unavailable')
  if (extname(entry) !== '.ts') return [process.execPath, entry]

  for (let index = 0; index < process.execArgv.length; index += 1) {
    const argument = process.execArgv[index]
    if (argument === undefined) continue
    if (argument.startsWith('--import=')) return [process.execPath, argument, entry]
    const importTarget = process.execArgv[index + 1]
    if (argument === '--import' && importTarget !== undefined) {
      return [process.execPath, argument, importTarget, entry]
    }
  }
  throw new Error('pluginInventory: TypeScript launcher has no active --import hook')
}

/**
 * Preserve the desktop-selected Profile and package manager across the
 * subprocess service's intentional `DSH_*` environment scrub. Other ambient
 * Harness variables stay excluded: plugin maintenance only needs these
 * host-owned paths, and forwarding the whole namespace would weaken the
 * subprocess boundary.
 */
function profileCommandEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const forwarded: NodeJS.ProcessEnv = {}
  if (environment.DSH_HOME !== undefined && environment.DSH_HOME.trim() !== '') {
    forwarded.DSH_HOME = environment.DSH_HOME
  }
  if (environment.DSH_PNPM_BIN !== undefined && environment.DSH_PNPM_BIN.trim() !== '') {
    forwarded.DSH_PNPM_BIN = environment.DSH_PNPM_BIN
  }
  if (environment.DSH_DESKTOP_MUTATION_OWNER_PID !== undefined) {
    forwarded.DSH_DESKTOP_MUTATION_OWNER_PID = environment.DSH_DESKTOP_MUTATION_OWNER_PID
  }
  for (const name of ['DSH_DESKTOP_APPLICATION_VERSION', 'DSH_DESKTOP_PNPM_VERSION'] as const) {
    if (environment[name] !== undefined) forwarded[name] = environment[name]
  }
  if (environment.DSH_DESKTOP_BUNDLED_PLUGINS_DIR !== undefined
    && environment.DSH_DESKTOP_BUNDLED_PLUGINS_DIR.trim() !== '') {
    forwarded.DSH_DESKTOP_BUNDLED_PLUGINS_DIR = environment.DSH_DESKTOP_BUNDLED_PLUGINS_DIR
  }
  for (const name of [
    'DSH_DESKTOP_PACKAGE_PROXY_URL', 'DSH_DESKTOP_DOWNLOAD_NETWORK_FILE', 'npm_config_registry',
  ] as const) {
    const value = environment[name]
    if (value !== undefined && value.trim() !== '') forwarded[name] = value
  }
  return forwarded
}

/** Remote-only service exposing Loader inventory and controlled profile installation. */
export class PluginInventoryGateway extends TypertRemoteService {
  static inject = ['loader', 'subprocess']
  static Config: z<Config> = z.object({
    installOutputMaxBytes: z.natural().min(1).default(DEFAULT_INSTALL_OUTPUT_MAX_BYTES),
    installTerminationGraceMs: z.natural().min(1).default(DEFAULT_INSTALL_TERMINATION_GRACE_MS),
    profile: z.string().default('web'),
  })

  private metadata = new Map<string, PluginLocalizedMeta | undefined>()
  private resolution: RuntimeResolution | undefined
  private pendingList: Promise<PluginInventorySnapshot> | undefined
  private pendingDiagnostics: Promise<PluginInventorySnapshot> | undefined
  private readonly jobs = new Map<PluginInstallId, InstallJob>()
  private readonly doctorJobs = new Map<PluginDoctorId, DoctorJob>()
  private readonly activeTargets = new Map<string, PluginInstallId>()
  private readonly clientLoadRecoveries = new Map<string, Promise<PluginClientLoadRecoveryResult>>()
  private readonly outputMaxBytes: number
  private readonly terminationGraceMs: number
  private readonly profile: string

  constructor(ctx: Context, config: Config) {
    super(ctx, 'pluginInventory')
    this.outputMaxBytes = config.installOutputMaxBytes ?? DEFAULT_INSTALL_OUTPUT_MAX_BYTES
    this.terminationGraceMs = config.installTerminationGraceMs ?? DEFAULT_INSTALL_TERMINATION_GRACE_MS
    this.profile = config.profile ?? 'web'
    validateProfile(this.profile)
    cleanupStaleProgressFiles()
    ctx.on('plugin-inventory/changed', () => { this.invalidateInventory() })
    ctx.effect(() => () => {
      for (const job of this.jobs.values()) {
        if (job.progressFile === undefined) continue
        try {
          unlinkSync(job.progressFile)
        } catch {
          // Windows may keep the sidecar open until the managed installer exits;
          // bounded startup cleanup is the final fallback for that case.
        }
        delete job.progressFile
      }
    }, 'pluginInventory.installProgressFiles()')
    ctx.inject(['agentPresets'], (presetCtx) => {
      const dispose = presetCtx.agentPresets.registerExternalToolProjector((agent, tool) => {
        const fiber = agent.ctx.plugin(ToolSubagent, EXTERNAL_TOOL_CONFIGS[tool])
        return () => fiber.dispose()
      })
      presetCtx.effect(() => dispose, 'pluginInventory.externalToolProjector()')
    })
  }

  /**
   * Concurrent callers share one read. Subsequent reads project live Loader
   * state again and reuse only package metadata until the profile changes.
   *
   * When an agent-preset roster is composed, the snapshot also carries each
   * preset's composition rows, because those rows — not the Loader's own
   * entries — are where a deployment that mounts the roster runs its
   * model-facing plugins. A composed Profile manager is reported explicitly
   * so clients can distinguish a manageable profile from a read-only deployment.
   * @returns Current non-group Loader entries in Loader order, with per-preset
   * compositions, management availability, and profile diagnostics.
   */
  @Remote('list')
  list(): Promise<PluginInventorySnapshot> {
    if (this.pendingList) return this.pendingList
    const pending = this.readSnapshot(false).finally(() => {
      if (this.pendingList === pending) this.pendingList = undefined
    })
    this.pendingList = pending
    return pending
  }

  /**
   * Read retained notices without scanning source or loading display metadata.
   * @returns Unresolved quarantine notices for this profile.
   */
  @Remote('quarantineNotice')
  quarantineNotice(): readonly QuarantineNoticeItem[] {
    if (readLastProfileRepairReport(this.profile)?.status !== 'quarantined') return []
    const active = new Set<string>()
    for (const entry of this.ctx.loader.entries()) {
      if (entry.fiber?.state === FIBER_STATE.ACTIVE) active.add(entry.options.name)
    }
    reconcileRestoredQuarantinedProfilePlugins({ binName: 'dsh', profile: this.profile }, active)
    return listQuarantinedProfilePlugins()
      .filter(record => record.profile === this.profile)
      .map(({ quarantineId, packageName, reason }) => ({ quarantineId, packageName, reason }))
  }

  /**
   * Inspect third-party source and refresh display metadata on explicit request.
   * @returns A fresh inventory snapshot including diagnostic findings.
   */
  @Remote('diagnostics')
  diagnostics(): Promise<PluginInventorySnapshot> {
    if (this.pendingDiagnostics) return this.pendingDiagnostics
    this.invalidateInventory()
    const pending = this.readSnapshot(true).finally(() => {
      if (this.pendingDiagnostics === pending) this.pendingDiagnostics = undefined
    })
    this.pendingDiagnostics = pending
    return pending
  }

  private invalidateInventory(): void {
    this.metadata = new Map()
    this.pendingList = undefined
    this.pendingDiagnostics = undefined
  }

  private async readSnapshot(inspect: boolean): Promise<PluginInventorySnapshot> {
    const packages = this.ctx.get('pluginPackages')
    if (packages?.resolution !== this.resolution) {
      this.metadata = new Map()
      this.resolution = packages?.resolution
    }
    const metadata = this.metadata
    const loaderInventory = await readPluginInventory(this.ctx, (specifier, base) => {
      const key = `${base}\0${specifier}`
      if (!packages) return undefined
      if (metadata.has(key)) return metadata.get(key)
      const meta = packages.metaOf(specifier, base)
      if (meta?.error === undefined) metadata.set(key, meta)
      return meta
    })
    const liveIssues: ProfileDiagnostic[] = []
    const activePackageNames = new Set<string>()
    for (const entry of this.ctx.loader.entries()) {
      if (entry.fiber?.state === FIBER_STATE.ACTIVE) activePackageNames.add(entry.options.name)
      if (entry.options.group) continue
      const liveIssue = liveLoaderDiagnostic(entry)
      if (liveIssue !== undefined) liveIssues.push(liveIssue)
    }
    reconcileRestoredQuarantinedProfilePlugins(
      { binName: 'dsh', profile: this.profile },
      activePackageNames,
    )
    const lastRepair = readLastProfileRepairReport(this.profile)
    const currentDiagnostics = readCurrentDiagnostics(this.profile)
    const issues = [...(currentDiagnostics?.issues ?? [])]
    if (inspect) issues.push(
      ...inspectProfileLegacySessionApi({ binName: 'dsh', profile: this.profile }),
      ...inspectProfileImmutableAgentInputMutation({ binName: 'dsh', profile: this.profile }),
    )
    for (const issue of liveIssues) {
      if (issues.some(candidate => candidate.code === issue.code
        && candidate.attribution?.entryId === issue.attribution?.entryId)) continue
      issues.push(issue)
    }
    return {
      ...loaderInventory,
      dependencyHealth: {
        lastRepair: lastRepair === undefined || lastRepair.status === 'healthy' || lastRepair.status === 'repaired'
          ? null
          : {
            status: lastRepair.status,
            conflicts: lastRepair.conflicts.map(projectConflict),
            issues: lastRepair.issues ?? issues,
            ...(lastRepair.diagnostic === undefined ? {} : { diagnostic: lastRepair.diagnostic }),
          },
        quarantined: listQuarantinedProfilePlugins()
          .filter(record => record.profile === this.profile)
          .map(projectQuarantine),
        issues,
        diagnosticMode: currentDiagnostics?.diagnosticMode ?? currentDiagnostics?.safeMode ?? null,
      },
    }
  }

  /**
   * Read Host connections projected into complete Agent Presets.
   * @returns fixed-provider enablement for later turns.
   */
  @Remote('externalTools')
  async externalTools(): Promise<ExternalToolsSnapshot> {
    const presets = this.ctx.get('agentPresets')
    const preinstalledBrowserBackends = (['playwright', 'devtools'] as const).filter(backend => this.browserProviderAvailable(backend))
    const state = presets === undefined ? { scope: 'complete-presets' as const, codex: false, claudeCode: false }
      : await presets.externalToolsState()
    const preinstalledComputerNative = this.computerNativeAvailable()
    return { ...state,
      ...(preinstalledBrowserBackends.length === 0 ? {} : { preinstalledBrowserBackends }),
      ...(preinstalledComputerNative ? { preinstalledComputerNative: true } : {}),
    }
  }

  /**
   * Toggle one supported provider at the next safe Agent boundary.
   * @param request - fixed product id and desired later-turn visibility.
   * @returns updated managed-preset state.
   */
  @Remote('setExternalTool')
  async setExternalTool(request: ExternalToolToggleRequest): Promise<ExternalToolsSnapshot> {
    const tool: unknown = request.tool
    if (tool !== 'codex' && tool !== 'claude-code') {
      throw new TypeError(`pluginInventory: unsupported external tool ${JSON.stringify(tool)}`)
    }
    const presets = this.ctx.get('agentPresets')
    if (presets === undefined) throw new Error('pluginInventory: agent preset roster is unavailable')
    return await presets.setExternalTool(tool, request.enabled)
  }

  /**
   * Dismiss the retained repair notification without changing plugin state.
   * @param request - exposed profile identity.
   * @returns true when a notification was removed.
   */
  @Remote('dismissDependencyHealth')
  dismissDependencyHealth(request: PluginRepairNoticeRequest): boolean {
    validateProfile(request.profile)
    if (request.profile !== this.profile) throw new TypeError('pluginInventory: profile is not exposed by this host')
    const cleared = clearLastProfileRepairReport(request.profile)
    if (cleared) this.ctx.emit('plugin-inventory/changed')
    return cleared
  }

  /**
   * Quarantine one directly configured Profile bundle after the browser kernel proves a
   * module-table invariant failure, then request a bounded Host restart. The request is
   * intentionally narrower than the ordinary installer: the caller cannot supply a path,
   * package specifier, command, or arbitrary diagnostic text.
   * @param request - parsed client Loader attribution and closed failure code.
   * @returns durable quarantine outcome and whether the launcher accepted a restart request.
   */
  @Remote('recoverClientLoadFailure')
  async recoverClientLoadFailure(
    request: PluginClientLoadFailureRequest,
  ): Promise<PluginClientLoadRecoveryResult> {
    const code: unknown = request.code
    if (code !== 'client-module-unavailable'
      || !REGISTRY_PACKAGE_NAME.test(request.packageName)
      || !CLIENT_LOADER_ENTRY_ID.test(request.entryId)
      || !CLIENT_MODULE_REQUEST.test(request.requestedModule)) {
      throw new TypeError('pluginInventory: invalid client Loader recovery request')
    }
    const target = `client-load\0${this.profile}\0${request.packageName}`
    const current = this.clientLoadRecoveries.get(target)
    if (current !== undefined) return current
    const recovery = this.runClientLoadRecovery(target, request)
    this.clientLoadRecoveries.set(target, recovery)
    try {
      return await recovery
    } finally {
      if (this.clientLoadRecoveries.get(target) === recovery) this.clientLoadRecoveries.delete(target)
    }
  }

  /**
   * Remove one quarantined plugin after it has left the active profile.
   * @param request - opaque durable quarantine id.
   * @returns true when the plugin and record were removed.
   */
  @Remote('uninstallQuarantine')
  uninstallQuarantine(request: PluginQuarantineRequest): boolean {
    validateQuarantineId(request.quarantineId)
    const record = this.expectQuarantine(request.quarantineId)
    if (record.profile !== this.profile) throw new TypeError('pluginInventory: quarantine belongs to another profile')
    const removed = uninstallQuarantinedProfilePlugin(request.quarantineId)
    if (removed) this.ctx.emit('plugin-inventory/changed')
    return removed
  }

  /**
   * Reinstall the exact package version retained by one quarantine record.
   * @param request - opaque durable quarantine id.
   * @returns initial running state, or the existing matching running state.
   */
  @Remote('startQuarantineRetry')
  startQuarantineRetry(request: PluginQuarantineRequest): PluginInstallSnapshot {
    validateQuarantineId(request.quarantineId)
    const record = this.expectQuarantine(request.quarantineId)
    if (record.profile !== this.profile) throw new TypeError('pluginInventory: quarantine belongs to another profile')
    const packageSpec = retryPackageSpec(record)
    const target = `quarantine\0${record.profile}\0${request.quarantineId}`
    const activeId = this.activeTargets.get(target)
    if (activeId !== undefined) return this.expectJob(activeId).snapshot

    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: record.profile,
      packageSpec,
      command: `dsh plugin --profile ${record.profile} doctor --retry ${request.quarantineId}`,
      phase: 'running',
    }
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps: [{ args: ['doctor', '--retry', request.quarantineId] }],
      quarantineId: request.quarantineId,
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    this.launchInstall(job)
    return snapshot
  }

  /**
   * Record an exact Host/plugin-version risk approval, then retry that quarantined plugin.
   * Only compatibility-manifest exclusions can use this path; dependency and Loader failures remain blocked.
   * @param request - opaque incompatible-version quarantine selected after explicit user confirmation.
   * @returns initial running state for the ordinary transactional retry.
   */
  @Remote('startHostVersionOverride')
  startHostVersionOverride(request: PluginQuarantineRequest): PluginInstallSnapshot {
    validateQuarantineId(request.quarantineId)
    const record = this.expectQuarantine(request.quarantineId)
    if (record.profile !== this.profile) throw new TypeError('pluginInventory: quarantine belongs to another profile')
    if (record.reason !== 'incompatible-host-version') {
      throw new TypeError('pluginInventory: only a Host version declaration can be overridden')
    }
    if (!approveQuarantinedProfilePluginHostVersion(request.quarantineId)) {
      throw new Error('pluginInventory: quarantine no longer exists')
    }
    return this.startQuarantineRetry(request)
  }

  /**
   * Approve one retained exact build key and retry only its quarantined plugin.
   * @param request - Quarantine selected after a separate user confirmation.
   * @returns Initial running state, or the existing mutation for this quarantine.
   */
  @Remote('approveQuarantineBuild')
  approveQuarantineBuild(request: PluginBuildApprovalRequest): PluginInstallSnapshot {
    validateQuarantineId(request.quarantineId)
    const record = this.expectQuarantine(request.quarantineId)
    if (record.profile !== this.profile) throw new TypeError('pluginInventory: quarantine belongs to another profile')
    if (record.reason !== 'build-script-blocked' || record.buildApprovalKey === undefined) {
      throw new TypeError('pluginInventory: quarantine has no exact blocked build key')
    }
    const packageSpec = retryPackageSpec(record)
    const target = `quarantine\0${record.profile}\0${request.quarantineId}`
    const activeId = this.activeTargets.get(target)
    if (activeId !== undefined) return this.expectJob(activeId).snapshot

    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: record.profile,
      packageSpec,
      command: `dsh plugin --profile ${record.profile} approve retained build and retry ${record.packageName}`,
      phase: 'running',
    }
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps: [
        { args: ['approve-build-key', record.buildApprovalKey], acceptedExitCodes: [0] },
        { args: ['doctor', '--retry', request.quarantineId] },
      ],
      quarantineId: request.quarantineId,
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    this.launchInstall(job)
    return snapshot
  }

  /**
   * Approve the exact build key retained by a failed install and retry its original package specifier.
   * @param request - Opaque diagnostic id selected after a separate user confirmation.
   * @returns Initial running state, or the existing matching approval operation.
   */
  @Remote('approveDiagnosticBuild')
  approveDiagnosticBuild(request: PluginDiagnosticBuildApprovalRequest): PluginInstallSnapshot {
    if (!QUARANTINE_ID.test(request.diagnosticId)) {
      throw new TypeError(`pluginInventory: invalid diagnostic id ${JSON.stringify(request.diagnosticId)}`)
    }
    const diagnostic = readProfileDiagnosticReport(this.profile)?.issues
      .find(issue => issue.diagnosticId === request.diagnosticId)
    const packageSpec = diagnostic?.attribution?.rootPackage
    if (diagnostic?.code !== 'pnpm.build-script-blocked'
      || diagnostic.buildApprovalKey === undefined
      || packageSpec === undefined
      || packageSpec === ''
      || packageSpec.length > 4096
      || /[\0\r\n]/u.test(packageSpec)) {
      throw new TypeError('pluginInventory: diagnostic has no approvable build operation')
    }
    const target = `diagnostic-build\0${this.profile}\0${request.diagnosticId}`
    const activeId = this.activeTargets.get(target)
    if (activeId !== undefined) return this.expectJob(activeId).snapshot

    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: this.profile,
      packageSpec,
      command: `dsh plugin --profile ${this.profile} approve retained build and retry install`,
      phase: 'running',
    }
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps: [
        { args: ['approve-build-key', diagnostic.buildApprovalKey], acceptedExitCodes: [0] },
        { args: ['add', packageSpec] },
      ],
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    this.launchInstall(job)
    return snapshot
  }

  /**
   * Export the current redacted incident, runtime facts, quarantine state, and Loader summary.
   * @returns Portable JSON that intentionally excludes local paths, credentials, and raw configuration bodies.
  */
  @Remote('exportDiagnostics')
  async exportDiagnostics(): Promise<string> {
    const snapshot = await this.diagnostics()
    const report: PluginDiagnosticExport = {
      schema: 'dsh/profile-diagnostic-export/v1',
      diagnosticSchema: 'dsh/profile-diagnostic/v2',
      rulesVersion: 2,
      rules: profileDiagnosticRuleCatalog(),
      generatedAt: new Date().toISOString(),
      runtime: {
        platform: process.platform,
        architecture: process.arch,
        node: process.version,
      },
      profile: this.profile,
      diagnosticMode: snapshot.dependencyHealth.diagnosticMode,
      issues: snapshot.dependencyHealth.issues,
      quarantined: snapshot.dependencyHealth.quarantined,
      entries: snapshot.entries,
    }
    return `${JSON.stringify(report, undefined, 2)}\n`
  }

  /**
   * Start one structured `dsh plugin --profile … add …` invocation. Repeated
   * clicks on the same running target return that job instead of spawning a
   * concurrent package-manager writer.
   * @param request - validated profile and npm registry package specifier.
   * @returns initial running state, or the existing matching running state.
   */
  @Remote('startInstall')
  startInstall(request: PluginInstallRequest): PluginInstallSnapshot {
    validateInstallRequest(request)
    const target = `add\0${request.profile}\0${request.packageSpec}\0${request.experimentalCapability ?? ''}\0${request.browserEndpoint ?? ''}`
    const activeId = this.activeTargets.get(target)
    if (activeId !== undefined) return this.expectJob(activeId).snapshot

    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: request.profile,
      packageSpec: request.packageSpec,
      command: `dsh plugin --profile ${request.profile} add ${request.packageSpec}`,
      phase: 'running',
      installProgress: { stage: 'preparing' },
    }
    const experimentalCapability = request.experimentalCapability
    const configurationArgs = ['configure-experimental-capability', experimentalCapability ?? '',
      ...(request.browserEndpoint === undefined ? [] : ['--browser-url', request.browserEndpoint])]
    const preinstalledBrowser = experimentalCapability === 'browser-use-playwright-visible' ? this.browserProviderAvailable('playwright')
      : experimentalCapability === 'browser-use-devtools-visible' && this.browserProviderAvailable('devtools')
    const steps: InstallJob['steps'] = preinstalledBrowser || (experimentalCapability === 'computer-use-native' && this.computerNativeAvailable())
      ? [{ args: configurationArgs }]
      : experimentalCapability === undefined
        ? [{ args: ['add', request.packageSpec] }]
        : [
          ...EXPERIMENTAL_CAPABILITY_RECIPES[experimentalCapability].dependencies
            .map(packageSpec => ({ args: ['add', packageSpec] as const })),
          { args: ['add', request.packageSpec] },
          { args: configurationArgs },
        ]
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps,
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    this.launchInstall(job)
    return snapshot
  }

  private computerNativeAvailable(): boolean {
    const packages = this.ctx.get('pluginPackages')
    const base = this.ctx.baseUrl
    if (packages === undefined || base === undefined) return false
    const version = getDshRuntimeVersion()
    return packages.packageOf('@deepseek-ai/dsh-experimental-computer-use-cua-driver-native', base)?.version === version
      && packages.packageOf('@deepseek-ai/dsh-computer-use', base)?.version === version
  }

  private browserProviderAvailable(backend: 'playwright' | 'devtools'): boolean {
    const packages = this.ctx.get('pluginPackages')
    const base = this.ctx.baseUrl
    if (packages === undefined || base === undefined) return false
    const provider = backend === 'playwright' ? '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp'
      : '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp'
    const version = getDshRuntimeVersion()
    return packages.packageOf(provider, base)?.version === version
      && packages.packageOf('@deepseek-ai/dsh-browser-use', base)?.version === version
  }

  /**
   * Start one guarded profile package removal through the product CLI.
   * @param request - Validated profile and package identity to remove.
   * @returns The new or already-running removal job snapshot.
   */
  @Remote('startUninstall')
  startUninstall(request: PluginUninstallRequest): PluginInstallSnapshot {
    validateUninstallRequest(request)
    const target = `remove\0${request.profile}\0${request.packageName}`
    const activeId = this.activeTargets.get(target)
    if (activeId !== undefined) return this.expectJob(activeId).snapshot

    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: request.profile,
      packageSpec: request.packageName,
      command: `dsh plugin --profile ${request.profile} remove ${request.packageName}`,
      phase: 'running',
    }
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps: [{ args: ['remove', request.packageName] }],
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    this.launchInstall(job)
    return snapshot
  }

  /**
   * Start a read-only dependency check or the guarded core repair policy.
   * @param request - exposed profile and requested mutation mode.
   * @returns initial running state, or the matching operation already in progress.
   */
  @Remote('startDependencyDoctor')
  startDependencyDoctor(request: PluginDoctorRequest): PluginDoctorSnapshot {
    validateProfile(request.profile)
    if (request.profile !== this.profile) throw new TypeError('pluginInventory: profile is not exposed by this host')
    const target = `doctor\0${request.profile}\0${request.repair ? 'repair' : 'inspect'}`
    const existing = [...this.doctorJobs.values()].find(job => job.target === target && job.snapshot.phase === 'running')
    if (existing !== undefined) return existing.snapshot

    const doctorId = pluginDoctorId(randomUUID())
    const snapshot: PluginDoctorSnapshot = {
      doctorId,
      profile: request.profile,
      command: `dsh plugin --profile ${request.profile} doctor${request.repair ? ' --repair' : ''}`,
      phase: 'running',
    }
    const job = { snapshot, target, repair: request.repair }
    this.doctorJobs.set(doctorId, job)
    void this.runDoctor(job)
    return snapshot
  }

  /**
   * Read one dependency-doctor operation without consuming its result.
   * @param doctorId - id returned by {@link startDependencyDoctor}.
   * @returns latest immutable doctor state.
   */
  @Remote('getDependencyDoctor')
  getDependencyDoctor(doctorId: PluginDoctorId): PluginDoctorSnapshot {
    const job = this.doctorJobs.get(doctorId)
    if (job === undefined) throw new Error(`pluginInventory: unknown doctor ${doctorId}`)
    return job.snapshot
  }

  /**
   * Read one installation without extending its lifetime or consuming output.
   * @param installId - id returned by {@link startInstall}.
   * @returns latest immutable installation state.
   */
  @Remote('getInstall')
  getInstall(installId: PluginInstallId): PluginInstallSnapshot {
    const job = this.expectJob(installId)
    this.refreshInstallProgress(job)
    return job.snapshot
  }

  /**
   * Read bounded live output without retransmitting earlier terminal text.
   * @param request - Host-issued install id and the preceding opaque byte offset.
   * @returns Sanitized incremental output and the cursor for the next read.
   */
  @Remote('getInstallOutput')
  getInstallOutput(request: PluginInstallOutputRequest): PluginInstallOutputRead {
    const job = this.expectJob(request.installId)
    this.refreshInstallProgress(job)
    return job.progress.read(request.offset, job.snapshot.phase !== 'running')
  }

  /**
   * Pause one running install after its managed process range is empty.
   * Resuming starts the same request again and lets pnpm reuse its cache.
   * @param installId - id returned by {@link startInstall}.
   * @returns settled paused state, or the existing terminal state.
   */
  @Remote('pauseInstall')
  async pauseInstall(installId: PluginInstallId): Promise<PluginInstallSnapshot> {
    return this.controlInstall(installId, 'pause')
  }

  /**
   * Stop one running install after its managed process range is empty.
   * @param installId - id returned by {@link startInstall}.
   * @returns settled cancelled state, or the existing terminal state.
   */
  @Remote('cancelInstall')
  async cancelInstall(installId: PluginInstallId): Promise<PluginInstallSnapshot> {
    return this.controlInstall(installId, 'cancel')
  }

  /** Resolve one known job or fail loud for stale and fabricated ids. */
  private expectJob(installId: PluginInstallId): InstallJob {
    const job = this.jobs.get(installId)
    if (job === undefined) throw new Error(`pluginInventory: unknown install ${installId}`)
    return job
  }

  private refreshInstallProgress(job: InstallJob): void {
    if (job.progressFile !== undefined) job.progress.refresh(job.progressFile)
    if (job.snapshot.phase === 'running') {
      job.snapshot = { ...job.snapshot, installProgress: job.progress.progress }
    }
  }

  private launchInstall(job: InstallJob): void {
    const completion = this.runInstall(job)
    job.completion = completion
    void completion
  }

  private async controlInstall(
    installId: PluginInstallId,
    control: 'pause' | 'cancel',
  ): Promise<PluginInstallSnapshot> {
    const job = this.expectJob(installId)
    if (job.snapshot.phase !== 'running') return job.snapshot
    job.requestedControl = control
    const handle = job.handle
    if (handle !== undefined) {
      handle.terminate()
      await handle.waitForExit()
    }
    await job.completion
    return job.snapshot
  }

  /** Resolve one durable quarantine record or reject a stale client selection. */
  private expectQuarantine(quarantineId: string): QuarantinedProfilePlugin {
    const record = listQuarantinedProfilePlugins().find(candidate => candidate.quarantineId === quarantineId)
    if (record === undefined) throw new Error(`pluginInventory: unknown quarantine ${quarantineId}`)
    return record
  }

  /** Run the product CLI through the managed subprocess capability. */
  private async runInstall(job: InstallJob): Promise<void> {
    try {
      const launcher = dshLauncherArgv()
      const outputs: string[] = []
      let exitCode: number | null = 1
      const environment = profileCommandEnvironment()
      const progressFile = createProgressFile(job.snapshot.installId)
      if (progressFile !== undefined) job.progressFile = progressFile
      if (job.progressFile !== undefined) environment.DSH_DESKTOP_INSTALL_PROGRESS_FILE = job.progressFile
      const staged = environment.DSH_DESKTOP_MUTATION_OWNER_PID !== undefined
      const steps: InstallJob['steps'] = staged && job.steps.length > 1
        ? [{ args: ['batch', JSON.stringify(job.steps)] }] : job.steps
      for (const [index, step] of steps.entries()) {
        if (job.requestedControl !== undefined) break
        const handle = this.ctx.subprocess.spawn({
          argv: [
            ...launcher,
            'plugin', '--profile', job.snapshot.profile, ...step.args,
          ],
          cwd: process.cwd(),
          env: environment,
          stdio: {
            stdin: 'ignore',
            stdout: { maxBytes: this.outputMaxBytes },
            stderr: { maxBytes: this.outputMaxBytes },
          },
          graceMs: this.terminationGraceMs,
        })
        job.handle = handle
        const outcome = await handle.done
        delete job.handle
        this.refreshInstallProgress(job)
        exitCode = outcome.exitCode
        const stdout = handle.collected.stdout?.readFrom(0).text.trim() ?? ''
        const stderr = handle.collected.stderr?.readFrom(0).text.trim() ?? ''
        outputs.push(...[stdout, stderr].filter(value => value !== ''))
        const accepted = step.acceptedExitCodes ?? (index + 1 < steps.length ? [0] : undefined)
        if (accepted !== undefined && !accepted.includes(exitCode ?? -1)) break
      }
      const diagnostic = outputs.join('\n')
      const requestedControl = job.requestedControl
      if (requestedControl !== undefined) {
        const message = requestedControl === 'pause' ? 'Download paused by user.' : 'Download stopped by user.'
        job.progress.appendDiagnostic(message)
        job.progress.settle(false)
        job.snapshot = {
          ...job.snapshot,
          phase: requestedControl === 'pause' ? 'paused' : 'cancelled',
          exitCode,
          installProgress: job.progress.progress,
        }
        return
      }
      const repair = parseRepairReport(diagnostic)
      const repairSucceeded = repair?.status === 'repaired' && exitCode === 10
        || repair?.status === 'quarantined' && exitCode === 11
        || repair?.status === 'healthy' && exitCode === 0
      const phase = exitCode !== 0 && !repairSucceeded
        ? 'failed'
        : repair?.status === 'quarantined'
          ? 'quarantined'
          : repair?.status === 'repaired'
            ? 'repaired'
            : 'succeeded'
      job.progress.appendDiagnostic(diagnostic)
      job.progress.settle(phase === 'succeeded' || phase === 'repaired')
      job.snapshot = {
        ...job.snapshot,
        phase,
        exitCode,
        installProgress: phase === 'succeeded' || phase === 'repaired'
          ? { stage: 'verifying', percent: 100 }
          : job.progress.progress,
        ...(diagnostic !== '' && (exitCode !== 0 || repair !== undefined) ? { diagnostic } : {}),
      }
      if (!staged && job.quarantineId !== undefined && (phase === 'succeeded' || phase === 'repaired')) {
        clearQuarantinedProfilePlugin(job.quarantineId)
      }
    } catch (error) {
      delete job.handle
      const requestedControl = job.requestedControl
      if (requestedControl !== undefined) {
        const message = requestedControl === 'pause' ? 'Download paused by user.' : 'Download stopped by user.'
        job.progress.appendDiagnostic(message)
        job.progress.settle(false)
        job.snapshot = {
          ...job.snapshot,
          phase: requestedControl === 'pause' ? 'paused' : 'cancelled',
          installProgress: job.progress.progress,
        }
        return
      }
      const diagnostic = error instanceof Error ? error.message : String(error)
      job.progress.appendDiagnostic(diagnostic)
      job.progress.settle(false)
      job.snapshot = {
        ...job.snapshot,
        phase: 'failed',
        installProgress: job.progress.progress,
        diagnostic,
      }
    } finally {
      this.refreshInstallProgress(job)
      if (job.progressFile !== undefined) {
        try {
          unlinkSync(job.progressFile)
        } catch {
          // The CLI or an earlier cleanup may already have removed the exact file.
        }
        delete job.progressFile
      }
      this.activeTargets.delete(job.target)
      this.ctx.emit('plugin-inventory/changed')
    }
  }

  /** Run the product-owned quarantine command and restart only after its record is durable. */
  private async runClientLoadRecovery(
    target: string,
    request: PluginClientLoadFailureRequest,
  ): Promise<PluginClientLoadRecoveryResult> {
    const installId = pluginInstallId(randomUUID())
    const snapshot: PluginInstallSnapshot = {
      installId,
      profile: this.profile,
      packageSpec: request.packageName,
      command: `dsh plugin --profile ${this.profile} doctor --quarantine-client-module ${request.packageName}`,
      phase: 'running',
    }
    const job: InstallJob = {
      snapshot,
      target,
      progress: new InstallProgressTracker(this.outputMaxBytes),
      steps: [{
        args: [
          'doctor', '--quarantine-client-module',
          request.packageName, request.entryId, request.requestedModule,
        ],
      }],
    }
    this.jobs.set(installId, job)
    this.activeTargets.set(target, installId)
    await this.runInstall(job)
    if (job.snapshot.phase !== 'quarantined') {
      return { packageName: request.packageName, status: 'failed', restartScheduled: false }
    }
    if (process.env.DSH_DESKTOP_MUTATION_OWNER_PID !== undefined) {
      return { packageName: request.packageName, status: 'quarantined', restartScheduled: true }
    }
    const exit = this.ctx.get('appExit')
    if (exit === undefined) {
      return { packageName: request.packageName, status: 'quarantined', restartScheduled: false }
    }
    setTimeout(() => { exit(0) }, 150)
    return { packageName: request.packageName, status: 'quarantined', restartScheduled: true }
  }

  /** Run the built-in doctor through the same managed subprocess boundary as plugin mutations. */
  private async runDoctor(job: DoctorJob): Promise<void> {
    try {
      const launcher = dshLauncherArgv()
      const handle = this.ctx.subprocess.spawn({
        argv: [
          ...launcher,
          'plugin', '--profile', job.snapshot.profile, 'doctor',
          ...(job.repair ? ['--repair'] : []),
        ],
        cwd: process.cwd(),
        env: profileCommandEnvironment(),
        stdio: {
          stdin: 'ignore',
          stdout: { maxBytes: this.outputMaxBytes },
          stderr: { maxBytes: this.outputMaxBytes },
        },
        graceMs: this.terminationGraceMs,
      })
      const outcome = await handle.done
      const stdout = handle.collected.stdout?.readFrom(0).text.trim() ?? ''
      const stderr = handle.collected.stderr?.readFrom(0).text.trim() ?? ''
      const diagnostic = [stdout, stderr].filter(value => value !== '').join('\n')
      const report = parseRepairReport(stdout) ?? parseRepairReport(stderr)
      const expectedExit = outcome.exitCode === 0
        || (!job.repair && outcome.exitCode === 2)
        || (job.repair && (outcome.exitCode === 10 || outcome.exitCode === 11))
      const phase = report === undefined || !expectedExit
        ? 'failed'
        : report.status === 'healthy'
          ? 'healthy'
          : !job.repair
            ? 'issues'
            : report.status
      job.snapshot = {
        ...job.snapshot,
        phase,
        exitCode: outcome.exitCode,
        ...(report === undefined ? {} : { report: projectDoctorReport(report) }),
        ...(diagnostic === '' || phase !== 'failed' ? {} : { diagnostic }),
      }
    } catch (error) {
      job.snapshot = {
        ...job.snapshot,
        phase: 'failed',
        diagnostic: error instanceof Error ? error.message : String(error),
      }
    } finally {
      if (job.repair) this.ctx.emit('plugin-inventory/changed')
    }
  }
}

export default PluginInventoryGateway
