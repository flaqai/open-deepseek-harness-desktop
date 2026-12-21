import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'tsdown'
import { JSDOM } from 'jsdom'
import { expect, it, vi } from 'vitest'
import configs from '../tsdown.preload.config.ts'

it('boots every bundled preload before DOM globals are available with only Electron available to sandbox require', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'dsh-preload-bundle-'))
  try {
    if (!Array.isArray(configs)) throw new Error('Expected separate preload build configurations')
    for (const config of configs) {
      const entries = Array.isArray(config.entry) ? config.entry : [config.entry]
      if (!entries.every((entry): entry is string => typeof entry === 'string')) {
        throw new Error('Expected preload entry paths')
      }
      await build({
        ...config,
        config: false,
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        entry: entries.map(entry => entry.replace(/^lib\//u, 'src/').replace(/\.js$/u, '.ts')),
        outDir,
        logLevel: 'silent',
      })
    }
    for (const name of ['preload', 'data-home-preload', 'titlebar-preload']) {
      const addEventListener = vi.fn()
      const exposeInMainWorld = vi.fn()
      const invoke = vi.fn(() => Promise.resolve({ error: '' }))
      const send = vi.fn()
      const require = vi.fn((id: string) => {
        if (id !== 'electron') throw new Error(`Sandbox cannot require ${id}`)
        return { contextBridge: { exposeInMainWorld }, ipcRenderer: { invoke, send, on: vi.fn(), removeListener: vi.fn() } }
      })
      runInNewContext(await readFile(join(outDir, `${name}.cjs`), 'utf8'), {
        require, window: { addEventListener }, location: { protocol: 'http:', hostname: '127.0.0.1' },
        process: { platform: 'darwin', argv: [] },
      }, { timeout: 1000 })
      expect(require).toHaveBeenCalledWith('electron')
      expect(addEventListener).toHaveBeenCalledWith('DOMContentLoaded', expect.any(Function), { once: true })
      if (name === 'preload') {
        expect(exposeInMainWorld).toHaveBeenCalledWith('deepSeekHarnessDesktop', expect.any(Object))
        const shortcuts = exposeInMainWorld.mock.calls.find(([name]) => name === 'dshDesktop')?.[1] as {
          protocolVersion: number
          shortcuts: { get(definitions: readonly object[]): Promise<object> }
        }
        expect(shortcuts.protocolVersion).toBe(1)
        await shortcuts.shortcuts.get([])
        expect(invoke).toHaveBeenCalledWith('dsh:desktop:shortcuts:get', [])
        const exposed = exposeInMainWorld.mock.calls.find(([name]) => name === 'deepSeekHarnessDesktop')?.[1] as {
          beginClientBoot(): { isolate(name: string, request: string): Promise<boolean>; mounted(): void } | undefined
          shell: { openLogDirectory(): Promise<{ error: string }>; reportReadiness(phase: 'client'): void }
        }
        expect(Object.keys(exposed)).toEqual([
          'beginClientBoot', 'editableMenu', 'communityFeedback', 'externalBrowser', 'menu', 'shell', 'releases', 'desktopWeb', 'workspaceRuntimes', 'icons', 'downloadNetwork',
          'bundledPlugins', 'externalTools', 'importedPlugins', 'diagnosticLab', 'pluginSnapshots', 'startupDiagnostics', 'processes',
          'chatBackground',
        ])
        expect(exposed).not.toHaveProperty('invoke')
        expect(exposed).not.toHaveProperty('send')
        expect(Object.isFrozen(exposed)).toBe(true)
        await expect(exposed.shell.openLogDirectory()).resolves.toEqual({ error: '' })
        expect(invoke).toHaveBeenCalledWith('dsh:desktop:log-directory:open')

        expect(exposed).not.toHaveProperty('nas')
        const boot = exposed.beginClientBoot()
        if (!boot) throw new Error('Missing boot handle')
        expect(exposed.beginClientBoot()).toBeUndefined()
        exposed.shell.reportReadiness('client')
        expect(send).not.toHaveBeenCalled()
        await boot.isolate('dsh-font', 'missing/client')
        expect(invoke).toHaveBeenCalledWith('dsh:desktop:isolate-client-plugin', 'dsh-font', 'missing/client')
        boot.mounted()
        expect(send.mock.calls).toEqual([['dsh:desktop:readiness', 'client']])
      }
    }
  } finally {
    await rm(outDir, { recursive: true, force: true })
  }
}, 20_000)

it.each(['win32', 'darwin', 'linux'])('opens a noreferrer market link through the %s main-frame bridge without a popup referrer', async (platform) => {
  const outDir = await mkdtemp(join(tmpdir(), 'dsh-preload-links-'))
  const dom = new JSDOM('<a href="https://github.com/example/plugin" target="_blank" rel="noopener noreferrer"><span>Plugin</span></a>', {
    url: 'http://127.0.0.1:38123/',
  })
  try {
    if (!Array.isArray(configs)) throw new Error('Expected preload configurations')
    await build({ ...configs[0], config: false, cwd: fileURLToPath(new URL('..', import.meta.url)),
      entry: ['src/preload.ts'], outDir, logLevel: 'silent' })
    const invoke = vi.fn(() => Promise.resolve())
    runInNewContext(await readFile(join(outDir, 'preload.cjs'), 'utf8'), {
      require: (id: string) => {
        if (id !== 'electron') throw new Error(`Sandbox cannot require ${id}`)
        return { contextBridge: { exposeInMainWorld: vi.fn() },
          ipcRenderer: { invoke, send: vi.fn(), on: vi.fn(), removeListener: vi.fn() } }
      },
      window: dom.window, document: dom.window.document, location: dom.window.location,
      MutationObserver: dom.window.MutationObserver, URL: dom.window.URL, console,
      process: { platform, argv: [], isMainFrame: true },
    }, { timeout: 1000 })
    dom.window.dispatchEvent(new dom.window.Event('DOMContentLoaded'))
    const click = new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    dom.window.document.querySelector('span')!.dispatchEvent(click)
    expect(invoke).toHaveBeenCalledWith('dsh:desktop:external-browser:open', 'https://github.com/example/plugin')
    expect(click.defaultPrevented).toBe(true)
  } finally {
    dom.window.close()
    await rm(outDir, { recursive: true, force: true })
  }
}, 20_000)
