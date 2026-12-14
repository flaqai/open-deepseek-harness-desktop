/** Native welcome window and its presentation-only renderer. */

import { fileURLToPath } from 'node:url'
import { BrowserWindow, ipcMain, nativeTheme, type BrowserWindowConstructorOptions, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import { desktopThemeBackground } from './desktop-theme.ts'
import type { DesktopLocale } from './locale.ts'
import { WELCOME_IPC, type WelcomeOperations } from './welcome-api.ts'

function welcomeTitlebarOverlay(dark: boolean) {
  return { color: '#00000000', symbolColor: dark ? '#F9FAFB' : '#0F1115', height: 42 }
}

/**
 * Resolve the welcome window's opaque theme background and workspace-matched bounds.
 * @param platform - operating system hosting Electron.
 * @param locale - shell-owned localized copy.
 * @param bounds - current workspace window bounds in display coordinates.
 * @param dark - effective appearance after applying the desktop theme preference.
 * @returns sandboxed window options with a locale-only preload.
 */
export function welcomeWindowOptions(
  platform: NodeJS.Platform,
  locale: DesktopLocale,
  bounds: Rectangle,
  dark: boolean,
): BrowserWindowConstructorOptions {
  return {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 960,
    minHeight: 640,
    resizable: true,
    maximizable: true,
    fullscreenable: false,
    show: false,
    title: locale.messages.welcomeTitle,
    backgroundColor: desktopThemeBackground('system', dark),
    ...(platform === 'darwin' ? {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 21, y: 21 },
    } as const : {}),
    ...(platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: welcomeTitlebarOverlay(dark),
    } as const : {}),
    webPreferences: {
      preload: fileURLToPath(new URL('./preload-welcome.cjs', import.meta.url)),
      additionalArguments: [`--dsh-welcome-locale=${locale.id}`],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  }
}

let disposeActiveHandlers: (() => void) | undefined

/**
 * Open the process's sole welcome window with desktop-owned operations.
 * Replaces IPC ownership immediately; the caller closes the previous native window.
 * @param locale - shell-owned localized copy.
 * @param operations - credential write and this-launch-only skip actions.
 * @param bounds - current workspace window bounds.
 * @param recordPresentation - durable acknowledgement after the renderer loads and before it becomes visible.
 * @param maximized - whether the workspace window is currently maximized.
 * @returns the visible window; a failed load destroys it before rejecting.
 */
export async function openWelcomeWindow(
  locale: DesktopLocale,
  operations: WelcomeOperations,
  bounds: Rectangle,
  recordPresentation: () => Promise<void>,
  maximized = false,
): Promise<BrowserWindow> {
  const window = new BrowserWindow(welcomeWindowOptions(process.platform, locale, bounds, nativeTheme.shouldUseDarkColors))
  const updateAppearance = (): void => {
    const dark = nativeTheme.shouldUseDarkColors
    window.setBackgroundColor(desktopThemeBackground('system', dark))
    if (process.platform === 'win32') window.setTitleBarOverlay(welcomeTitlebarOverlay(dark))
  }
  nativeTheme.on('updated', updateAppearance)
  window.once('closed', () => { nativeTheme.removeListener('updated', updateAppearance) })
  disposeActiveHandlers?.()
  let active = true
  const disposeHandlers = (): void => {
    if (!active) return
    active = false
    for (const channel of [
      WELCOME_IPC.analyticsEnabled, WELCOME_IPC.analytics, WELCOME_IPC.takeNotice, WELCOME_IPC.saveApiKey,
      WELCOME_IPC.skip, WELCOME_IPC.start, WELCOME_IPC.cancel, WELCOME_IPC.copyLink,
    ]) {
      ipcMain.removeHandler(channel)
    }
    disposeActiveHandlers = undefined
  }
  disposeActiveHandlers = disposeHandlers
  const assertSender = (event: IpcMainInvokeEvent): void => {
    if (!active || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('desktop welcome: rejected action from an unowned frame')
    }
  }
  ipcMain.handle(WELCOME_IPC.analyticsEnabled, (event) => {
    assertSender(event)
    return operations.analyticsEnabled()
  })
  ipcMain.handle(WELCOME_IPC.analytics, async (event, eventName: unknown, attributes: unknown) => {
    assertSender(event)
    if (typeof attributes !== 'object' || attributes === null || Array.isArray(attributes)) throw new Error('desktop welcome: invalid analytics attributes')
    if (eventName === 'auth_page_click' && 'button_name' in attributes && Object.keys(attributes).length === 1
      && (attributes.button_name === 'sign_in' || attributes.button_name === 'api-key')) {
      await operations.analytics?.(eventName, { button_name: attributes.button_name })
    } else if ((eventName === 'auth_page_view' || eventName === 'api_key_save_click') && Object.keys(attributes).length === 0) {
      await operations.analytics?.(eventName, {})
    } else throw new Error('desktop welcome: invalid analytics event')
  })
  ipcMain.handle(WELCOME_IPC.takeNotice, async (event) => { assertSender(event); return operations.takeNotice() })
  ipcMain.handle(WELCOME_IPC.saveApiKey, async (event, value: unknown) => {
    assertSender(event)
    if (typeof value !== 'string' || !/^[\x21-\x7e]+$/.test(value)) return { ok: false }
    return operations.saveApiKey(value)
  })
  ipcMain.handle(WELCOME_IPC.skip, async (event) => {
    assertSender(event)
    await operations.skip()
  })
  ipcMain.handle(WELCOME_IPC.start, async (event) => { assertSender(event); return operations.startSignIn() })
  ipcMain.handle(WELCOME_IPC.cancel, async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string') throw new Error('desktop welcome: invalid attempt')
    return operations.cancelSignIn(id)
  })
  ipcMain.handle(WELCOME_IPC.copyLink, async (event, id: unknown) => {
    assertSender(event)
    if (typeof id !== 'string') throw new Error('desktop welcome: invalid attempt')
    return operations.copySignInLink(id)
  })
  window.once('closed', disposeHandlers)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => { event.preventDefault() })
  try {
    await window.loadFile(fileURLToPath(new URL('../renderer/welcome.html', import.meta.url)))
    const light = desktopThemeBackground('light', false)
    const dark = desktopThemeBackground('dark', false)
    await window.webContents.insertCSS(`html { background-color: light-dark(${light}, ${dark}); }`)
    await recordPresentation()
  } catch (error) {
    disposeHandlers()
    if (!window.isDestroyed()) window.destroy()
    throw error
  }
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- The closed callback can clear active during either awaited operation.
  if (active && !window.isDestroyed()) {
    if (maximized) window.maximize()
    window.show()
    void Promise.resolve().then(() => operations.analytics?.('auth_page_view', {})).catch((error: unknown) => {
      console.warn('desktop welcome: initial analytics submission failed', error)
    })
  }
  return window
}
