/** Plan optional registry updates before desktop-owned presets are installed. */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gt, prerelease, satisfies, valid, validRange } from 'semver'
import { desktopDictionary } from './desktop-locale.ts'
import { readRecoveryPluginInventory } from './recovery-plugins.ts'

export interface StartupOnlinePluginVersion {
  readonly packageName: string
  readonly version: string
}

interface RegistryMetadata {
  readonly name?: unknown
  readonly version?: unknown
  readonly engines?: { readonly dsh?: unknown }
  readonly peerDependencies?: Record<string, unknown>
  readonly dsh?: { readonly bundle?: { readonly patch?: unknown; readonly platforms?: readonly string[] } }
}

export interface StartupPluginUpdateOffer extends StartupOnlinePluginVersion {
  readonly installedVersion: string
}

/** Text and optional package choices rendered by the local startup page. */
export interface StartupPluginUpdatePrompt {
  readonly title: string
  readonly message: string
  readonly detail?: string
  readonly warning?: string
  readonly offers?: readonly StartupPluginUpdateOffer[]
  readonly accept: string
  readonly dismiss?: string
}

function onlineBinding(spec: string): boolean {
  return registryBinding(spec) || /^(?:npm:|github:|git\+https:\/\/|git\+ssh:\/\/|git@github\.com:)/iu.test(spec)
}

function registryBinding(spec: string): boolean {
  return spec.trim() !== '' && (spec === 'latest' || validRange(spec) !== null)
}

/** A direct online binding takes priority over a preset; stable registry packages can be checked here. */
export async function readStartupOnlinePlugins(
  home: string,
): Promise<{ bindings: Set<string>; candidates: StartupOnlinePluginVersion[] }> {
  const profile = join(home, 'profiles', 'web', 'package.json')
  const { dependencies } = JSON.parse(await readFile(profile, 'utf8')) as { dependencies?: Record<string, string> }
  const bindings = new Set(Object.entries(dependencies ?? {}).filter(([, spec]) => (
    typeof spec === 'string' && onlineBinding(spec)
  )).map(([name]) => name))
  const { plugins } = await readRecoveryPluginInventory(home)
  const candidates = plugins.flatMap((plugin) => {
    const spec = dependencies?.[plugin.packageName]
    if (spec === undefined || !registryBinding(spec) || !plugin.enabled || plugin.installation !== 'installed'
      || plugin.version === undefined || valid(plugin.version) === null) return []
    return [{ packageName: plugin.packageName, version: plugin.version }]
  })
  return { bindings, candidates }
}

/** Verify identity and apply the Loader's engine-first compatibility rules before touching the candidate. */
export function compatibleOnlineUpdate(
  current: StartupOnlinePluginVersion, metadata: RegistryMetadata, harnessVersion: string, platform: NodeJS.Platform,
): StartupOnlinePluginVersion | undefined {
  const version = metadata.version
  const bundle = metadata.dsh?.bundle
  if (metadata.name !== current.packageName || typeof version !== 'string' || valid(version) === null
    || prerelease(version) !== null || !gt(version, current.version) || bundle === undefined
    || !(typeof bundle.patch === 'string' && bundle.patch.length > 0
      || Array.isArray(bundle.patch) && bundle.patch.length > 0 && bundle.patch.every(path => typeof path === 'string' && path.length > 0))
    || (bundle.platforms !== undefined && (!Array.isArray(bundle.platforms) || !bundle.platforms.includes(platform)))) return undefined
  const engine = metadata.engines?.dsh
  const ranges = engine === undefined
    ? Object.entries(metadata.peerDependencies ?? {}).filter(([name]) => (
      name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')
    )).map(([, range]) => range)
    : [engine]
  const matchesHost = (range: unknown): boolean => {
    if (typeof range !== 'string' || range.trim() === '') return false
    if (engine === undefined && ['workspace:^', 'workspace:~', 'workspace:*'].includes(range)) return true
    return satisfies(harnessVersion, range, { includePrerelease: true })
  }
  if (!ranges.every(matchesHost)) return undefined
  return { packageName: current.packageName, version }
}

/** Native copy is independent of the Profile and the plugin market. */
export function startupOnlinePluginUpdateCopy(locale: string) {
  return desktopDictionary(locale, {
    zh: {
      title: '更新已安装的插件',
      check: '桌面客户端已升级。要联网检查已安装插件的兼容更新吗？已有在线来源优先，其余预装插件由客户端处理。',
      checkAction: '联网检查', continueAction: '跳过并启动',
      install: '勾选要下载的插件。未勾选的插件保留当前版本。',
      installAction: '下载并更新',
      noUpdates: '没有找到可安装的兼容更新。',
      checkFailed: '部分插件来源未能检查。你可以继续启动。',
      installFailed: '本次插件更新未能完成。将继续启动。',
      responseFailed: '操作未完成，请重试。',
    },
    en: {
      title: 'Update installed plugins',
      check: 'Desktop was upgraded. Check online for compatible updates to installed plugins? Existing online sources take priority over bundled presets.',
      checkAction: 'Check online', continueAction: 'Skip and start',
      install: 'Select plugins to download. Unselected plugins keep their current versions.',
      installAction: 'Download and update',
      noUpdates: 'No installable compatible updates were found.',
      checkFailed: 'Some plugin sources could not be checked. You can continue starting the app.',
      installFailed: 'Plugin updates could not finish. The app will continue starting.',
      responseFailed: 'The action could not be completed. Please try again.',
    },
  })
}
