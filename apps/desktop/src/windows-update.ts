/** Single-use, installed Windows update. The renderer can select a release, never a program or arguments. */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { DesktopReleaseDownloader } from './release-downloader.ts'
import type { DesktopReleaseStatus } from './release-checker.ts'

export type InstallResult = 'blocked' | 'failed' | 'cancelled' | 'started'
export interface WindowsInstaller {
  path: string
  sha256: string
  version: string
}
interface Handoff {
  available(): boolean
  commit(): void
  cancel(): void
}

interface InstallOwner {
  downloader: Pick<DesktopReleaseDownloader, 'start' | 'verifiedWindowsInstaller' | 'invalidateInstaller'>
  current(): boolean
  idle(): Promise<boolean>
  prepare(installer: WindowsInstaller): Promise<Handoff>
  restart(commit: () => void): Promise<void>
}

/** Bind one confirmation to the exact public release and source shown in About. */
export function matchesUpdate(release: DesktopReleaseStatus, version: unknown, tag: unknown, source: unknown): boolean {
  return release.phase === 'available' && release.latestVersion === version && release.tagName === tag
    && (release.source ?? 'github') === source
}

/** ZIP builds have no adjacent uninstaller. The helper additionally validates the registration. */
export function supportsWindowsUpdate(packaged: boolean, executable: string, resources: string): boolean {
  return packaged && process.platform === 'win32' && process.arch === 'x64'
    && existsSync(join(dirname(executable), 'Uninstall Open DeepSeek Harness Desktop.exe'))
    && existsSync(join(resources, 'windows-update.ps1'))
}

/** Join an existing download and give up on any ambiguity. Never retry an installation on a poll. */
export class WindowsUpdate {
  #active = false
  get active(): boolean { return this.#active }

  async install(owner: InstallOwner): Promise<InstallResult> {
    if (this.#active || !owner.current()) return 'blocked'
    this.#active = true
    let helper: Handoff | undefined
    const handoff = { committed: false }
    try {
      const download = await owner.downloader.start()
      if (download.phase === 'cancelled') return 'cancelled'
      if (download.phase !== 'ready' || !owner.current()) return 'failed'
      if (!await owner.idle() || !owner.current()) return 'blocked'
      try {
        const installer = await owner.downloader.verifiedWindowsInstaller()
        if (!owner.current()) return 'failed'
        helper = await owner.prepare(installer)
      } catch (error) {
        owner.downloader.invalidateInstaller(download)
        throw error
      }
      // Recheck after hashing the potentially large package, immediately before entering teardown.
      if (!owner.current() || !await owner.idle() || !owner.current() || !helper.available()) return 'blocked'
      const prepared = helper
      await owner.restart(() => {
        prepared.commit()
        handoff.committed = true
      })
      return handoff.committed ? 'started' : 'blocked'
    } finally {
      if (!handoff.committed) helper?.cancel()
      this.#active = false
    }
  }
}

/** Keep the helper gated on a private pipe until all desktop-owned processes have shut down. */
export function prepareWindowsUpdate(
  installer: WindowsInstaller, executable: string, resources: string, currentVersion: string,
): Promise<Handoff> {
  const systemRoot = process.env.SystemRoot
  if (!systemRoot) throw /* plain-error: invalid local process environment, consumed by install handler */ new Error('Missing SystemRoot')
  const child = spawn(join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned',
    '-File', join(resources, 'windows-update.ps1'), '-DesktopPid', String(process.pid),
    '-Executable', executable, '-Installer', installer.path, '-Checksum', installer.sha256,
    '-CurrentVersion', currentVersion, '-TargetVersion', installer.version,
  ], { cwd: dirname(installer.path), windowsHide: true, detached: true, stdio: ['pipe', 'pipe', 'ignore'] })
  return new Promise((resolve, reject) => {
    let live = true
    const timer = setTimeout(() => { fail() }, 120_000)
    function fail(): void {
      live = false
      clearTimeout(timer)
      child.stdin.destroy()
      reject(/* plain-error: helper pipe closed without a valid handshake */ new Error('Windows update preflight failed'))
    }
    child.on('error', fail)
    child.once('exit', fail)
    child.stdin.on('error', fail)
    child.stdout.on('error', fail)
    let line = ''
    child.stdout.on('data', (chunk: Buffer) => {
      line += chunk.toString('ascii')
      if (!line.includes('\n') && line.length <= 7) return
      if (!live || line.trim() !== 'READY') { fail(); return }
      clearTimeout(timer)
      resolve({
        available: () => live,
        cancel: () => { child.stdin.end() },
        commit: () => {
          if (!live) throw /* plain-error: teardown lost the prepared process */ new Error('Windows update helper exited')
          child.stdin.end('INSTALL\n')
          child.stdout.destroy()
          child.unref()
        },
      })
    })
  })
}
