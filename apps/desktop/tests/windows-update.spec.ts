import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { matchesUpdate, supportsWindowsArm64Migration, windowsArm64DependenciesCompatible, WindowsUpdate } from '../src/windows-update.ts'
import type { DesktopReleaseDownloadStatus } from '../src/release-downloader.ts'
import { createDesktopLifecycle } from '../src/window-lifecycle.ts'

function setup() {
  const calls: string[] = []
  const helper = { available: () => true, commit: () => { calls.push('install') }, cancel: () => { calls.push('cancel') } }
  const lifecycle = createDesktopLifecycle({
    createWindow: () => { throw new Error('unexpected window') },
    getWindow: () => undefined,
    readCloseBehavior: () => 'tray',
    disposeHost: async () => { calls.push('stop') },
    releaseQuit: () => { calls.push('exit') },
    reportError: vi.fn(),
  })
  const owner = {
    downloader: {
      start: vi.fn(async (): Promise<DesktopReleaseDownloadStatus> => ({ phase: 'ready', version: '2', fileName: 'a.exe' })),
      invalidateInstaller: vi.fn(),
      verifiedWindowsInstaller: vi.fn(async () => ({ path: 'a.exe', sha256: 'a'.repeat(64), version: '2' })),
    },
    current: vi.fn(() => true),
    idle: vi.fn(async () => true),
    prepare: vi.fn(async () => helper),
    restart: vi.fn((commit: () => void) => lifecycle.requestRestart(commit)),
  }
  return { calls, helper, owner, update: new WindowsUpdate() }
}

it('accepts only the exact source, tag and version confirmed by the user', () => {
  const release = { phase: 'available' as const, currentVersion: '1', latestVersion: '2', publishedAt: '', tagName: 'v2', releaseUrl: '' }
  expect(matchesUpdate(release, '2', 'v2', 'github')).toBe(true)
  expect(matchesUpdate(release, '2', 'v2', 'cnb')).toBe(false)
  expect(matchesUpdate(release, '1', 'v2', 'github')).toBe(false)
  expect(matchesUpdate(release, '2', 'dsh-v2', 'github')).toBe(false)
  expect(matchesUpdate({ phase: 'unsupported' }, '2', 'v2', 'github')).toBe(false)
})

it('stops the host before handing off, with no concurrent second installation', async () => {
  const { owner, calls, update } = setup()
  const first = update.install(owner)
  await expect(update.install(owner)).resolves.toBe('blocked')
  await expect(first).resolves.toBe('started')
  expect(calls).toEqual(['stop', 'install', 'exit'])
  expect(owner.idle).toHaveBeenCalledTimes(2)
  expect(owner.downloader.start).toHaveBeenCalledOnce()
})

it.each(['busy', 'busy after hash', 'stale', 'cancelled', 'failed digest', 'shutdown refused', 'helper exited'])(
  'never authorizes an installation if %s', async (scenario) => {
    const { owner, calls, helper, update } = setup()
    if (scenario === 'busy') owner.idle.mockResolvedValue(false)
    if (scenario === 'busy after hash') owner.idle.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    if (scenario === 'stale') owner.current.mockReturnValueOnce(true).mockReturnValue(false)
    if (scenario === 'cancelled') owner.downloader.start.mockResolvedValue({ phase: 'cancelled', version: '2' })
    if (scenario === 'failed digest') owner.downloader.verifiedWindowsInstaller.mockRejectedValue(new Error('checksum'))
    if (scenario === 'shutdown refused') owner.restart.mockResolvedValue(undefined)
    if (scenario === 'helper exited') helper.available = () => false
    const result = update.install(owner)
    if (scenario === 'failed digest') await expect(result).rejects.toThrow('checksum')
    else await expect(result).resolves.not.toBe('started')
    expect(calls).toEqual(['busy after hash', 'shutdown refused', 'helper exited'].includes(scenario) ? ['cancel'] : [])
    expect(owner.downloader.invalidateInstaller).toHaveBeenCalledTimes(scenario === 'failed digest' ? 1 : 0)
    expect(update.active).toBe(false)
  },
)

it('ships the helper, gates silent installation on parent exit and refuses forced shutdown for automatic updates', async () => {
  const read = (path: string) => readFile(new URL('../' + path, import.meta.url), 'utf8')
  const config = await read('electron-builder.yml')
  const helper = await read('build/windows-update.ps1')
  const installer = await read('build/installer.nsh')
  expect(config).toContain('to: windows-update.ps1')
  expect(config).toContain('to: windows-registration.ps1')
  const steps = ['ComputeHash($lock)', 'ReadLine()', 'WaitForExit(90000)', '/DSHAUTO=1 /ADDCLI=$cli /D=$directory"',
    'Get-UpdateMode $TargetVersion', 'Start-Process -FilePath $Executable']
  let previous = -1
  for (const step of steps) {
    const position = helper.indexOf(step)
    expect(position).toBeGreaterThan(previous)
    previous = position
  }
  expect(installer).toMatch(/"DSHAUTO" ""[^]*automatic-update-refused[^]*Quit[^]*-Action stop/u)
})

it('offers a native download only to installed x64 builds running under Windows ARM translation', () => {
  expect(supportsWindowsArm64Migration('win32', 'x64', true, true)).toBe(false)
  expect(supportsWindowsArm64Migration('win32', 'x64', true, true, true)).toBe(true)
  expect(supportsWindowsArm64Migration('win32', 'x64', true, false, true)).toBe(false)
  expect(supportsWindowsArm64Migration('win32', 'x64', false, true, true)).toBe(false)
  expect(supportsWindowsArm64Migration('win32', 'arm64', false, true, true)).toBe(false)
  expect(supportsWindowsArm64Migration('darwin', 'x64', true, true, true)).toBe(false)
})

it('checks direct package CPU declarations and terminal prebuilds without executing plugins', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-migrate-'))
  const profile = join(home, 'profiles', 'web')
  const plugin = join(profile, 'node_modules', 'example')
  try {
    await mkdir(plugin, { recursive: true })
    await writeFile(join(profile, 'package.json'), JSON.stringify({ dependencies: { example: '1.0.0' } }))
    for (const cpu of [['x64'], ['!arm64']]) {
      await writeFile(join(plugin, 'package.json'), JSON.stringify({ cpu }))
      expect(await windowsArm64DependenciesCompatible(home)).toBe(false)
    }
    await writeFile(join(plugin, 'package.json'), JSON.stringify({ cpu: ['arm64', 'x64'] }))
    expect(await windowsArm64DependenciesCompatible(home)).toBe(true)
    await mkdir(join(profile, 'node_modules/node-pty/prebuilds/win32-x64'), { recursive: true })
    expect(await windowsArm64DependenciesCompatible(home)).toBe(false)
  } finally { await rm(home, { recursive: true, force: true }) }
})
