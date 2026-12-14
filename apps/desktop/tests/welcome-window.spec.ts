import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

const load = vi.hoisted(() => ({ path: '', shown: false, destroyed: false, maximized: false }))
const handlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>())

vi.mock('electron', () => ({
  app: { getAppPath: () => join(process.cwd(), 'lib') },
  BrowserWindow: class {
    webContents = {
      mainFrame: {},
      insertCSS: async () => '',
      setWindowOpenHandler: () => undefined,
      on: () => undefined,
    }
    once() { return this }
    async loadFile(path: string) {
      load.path = path
      await access(path)
    }
    isDestroyed() { return load.destroyed }
    show() { load.shown = true }
    maximize() { load.maximized = true }
    destroy() { load.destroyed = true }
  },
  nativeTheme: { shouldUseDarkColors: false, on: () => undefined, removeListener: () => undefined },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => { handlers.set(channel, handler) },
    removeHandler: (channel: string) => { handlers.delete(channel) },
  },
}))

import { desktopThemeBackground } from '../src/desktop-theme.ts'
import { resolveDesktopLocale } from '../src/locale.ts'
import { openWelcomeWindow, welcomeWindowOptions } from '../src/welcome-window.ts'
import { WELCOME_IPC } from '../src/welcome-api.ts'

describe('native desktop welcome file', () => {
  it('contains a rejected initial analytics request while keeping the welcome visible', async () => {
    load.shown = false
    load.destroyed = false
    const error = new Error('desktop welcome: Web request failed (500)')
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await openWelcomeWindow(resolveDesktopLocale('en'), {
        analyticsEnabled: async () => true,
        analytics: async () => { throw error },
        takeNotice: async () => undefined,
        startSignIn: async () => { throw new Error('unused') },
        cancelSignIn: async () => { throw new Error('unused') },
        copySignInLink: async () => undefined,
        saveApiKey: async () => ({ ok: false }),
        skip: async () => undefined,
      }, { x: 0, y: 0, width: 1440, height: 920 }, async () => undefined)
      await vi.waitFor(() => { expect(warning).toHaveBeenCalledWith('desktop welcome: initial analytics submission failed', error) })
      expect(load.shown).toBe(true)
      expect(load.destroyed).toBe(false)
    } finally {
      warning.mockRestore()
    }
  })

  it('uses the workspace window bounds instead of the upstream fixed-size dialog', () => {
    const options = welcomeWindowOptions('darwin', resolveDesktopLocale('en'), { x: 80, y: 40, width: 1100, height: 760 }, false)
    expect(options).toMatchObject({ x: 80, y: 40, width: 1100, height: 760, minWidth: 960, minHeight: 640, resizable: true })
  })

  it.each(['darwin', 'win32', 'linux'] as const)('uses the opaque workspace palette on %s', (platform) => {
    const locale = resolveDesktopLocale('en')
    const bounds = { x: 0, y: 0, width: 1440, height: 920 }
    for (const dark of [false, true]) {
      const options = welcomeWindowOptions(platform, locale, bounds, dark)
      expect(options.backgroundColor).toBe(desktopThemeBackground('system', dark))
      expect(options.vibrancy).toBeUndefined()
      expect(options.backgroundMaterial).toBeUndefined()
      if (platform === 'win32') {
        expect(options.titleBarOverlay).toMatchObject({ symbolColor: dark ? '#F9FAFB' : '#0F1115' })
      }
    }
  })

  it('loads the packaged renderer beside lib even when Electron appPath is lib', async () => {
    load.shown = false
    load.destroyed = false
    load.maximized = false
    let recordedBeforeShow = false
    await openWelcomeWindow(resolveDesktopLocale('en'), {
      analyticsEnabled: async () => false,
      takeNotice: async () => undefined,
      startSignIn: async () => { throw new Error('unused') },
      cancelSignIn: async () => { throw new Error('unused') },
      copySignInLink: async () => undefined,
      saveApiKey: async () => ({ ok: false }),
      skip: async () => undefined,
    }, { x: 0, y: 0, width: 1440, height: 920 }, async () => { recordedBeforeShow = !load.shown }, true)
    expect(load.path).toBe(fileURLToPath(new URL('../renderer/welcome.html', import.meta.url)))
    expect(recordedBeforeShow).toBe(true)
    expect(load.shown).toBe(true)
    expect(load.maximized).toBe(true)
  })

  it('does not show an unrecorded welcome when durable acknowledgement fails', async () => {
    load.shown = false
    load.destroyed = false
    await expect(openWelcomeWindow(resolveDesktopLocale('en'), {
      analyticsEnabled: async () => false,
      takeNotice: async () => undefined,
      startSignIn: async () => { throw new Error('unused') },
      cancelSignIn: async () => { throw new Error('unused') },
      copySignInLink: async () => undefined,
      saveApiKey: async () => ({ ok: false }),
      skip: async () => undefined,
    }, { x: 0, y: 0, width: 1440, height: 920 }, async () => { throw new Error('disk unavailable') }))
      .rejects.toThrow('disk unavailable')
    expect(load.shown).toBe(false)
    expect(load.destroyed).toBe(true)
  })
})

it('accepts only permitted event fields and reads the current policy over IPC', async () => {
  const analytics = vi.fn(async () => {})
  let enabled = true
  const window = await openWelcomeWindow(resolveDesktopLocale('en'), {
    takeNotice: async () => undefined,
    startSignIn: async () => { throw new Error('unused') },
    cancelSignIn: async () => { throw new Error('unused') },
    copySignInLink: async () => undefined,
    saveApiKey: async () => ({ ok: false }),
    skip: async () => undefined,
    analytics,
    analyticsEnabled: async () => enabled,
  }, { x: 0, y: 0, width: 1440, height: 920 }, async () => undefined)
  const own = { sender: window.webContents, senderFrame: window.webContents.mainFrame }
  const policy = handlers.get(WELCOME_IPC.analyticsEnabled)!
  expect(await policy(own)).toBe(true)
  enabled = false
  expect(await policy(own)).toBe(false)
  const report = handlers.get(WELCOME_IPC.analytics)!
  await report(own, 'auth_page_click', { button_name: 'api-key' })
  expect(analytics).toHaveBeenLastCalledWith('auth_page_click', { button_name: 'api-key' })
  await expect(report(own, 'auth_page_click', { button_name: 'api-key', token: 'private' })).rejects.toThrow('invalid analytics')
  await expect(report(own, 'desktop_app_launch', {})).rejects.toThrow('invalid analytics')
  await expect(report(own, 'auth_page_view', null)).rejects.toThrow('invalid analytics')
  await report(own, 'api_key_save_click', {})
  expect(analytics).toHaveBeenLastCalledWith('api_key_save_click', {})
})
