import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { BrowserWindow } from 'electron'
import type { ShortcutBinding, ShortcutCommandId, ShortcutConfigSnapshot, ShortcutDefinition, ShortcutSaveResult } from '@deepseek-ai/dsh-client-shortcuts/protocol'
import { DESKTOP_IPC } from '../src/desktop-ipc-protocol.ts'

const ipc = vi.hoisted(() => ({ handle: vi.fn(), removeHandler: vi.fn() }))
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events')
  class NativeWebContents extends EventEmitter {
    mainFrame = { url: '', name: '', parent: null }
    focusedFrame = this.mainFrame
    isDestroyed = () => false
    isFocused = () => true
    send = vi.fn()
    setIgnoreMenuShortcuts = vi.fn()
    focus = vi.fn()
    sendInputEvent = vi.fn()
  }
  class NativeWindow extends EventEmitter {
    webContents = new NativeWebContents()
    isDestroyed = () => false
    isFocused = vi.fn(() => true)
    isEnabled = vi.fn(() => true)
    close = vi.fn()
  }
  return { ipcMain: ipc, BrowserWindow: NativeWindow }
})
const { installDesktopShortcuts } = await import('../src/keyboard.ts')

it('keeps shortcut preferences device-local and rejects the split titlebar and other Runtime origins', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'dsh-shortcuts-'))
  onTestFinished(async () => { await rm(userData, { recursive: true, force: true }) })
  const frame = { url: 'http://127.0.0.1:42444/app', name: '', parent: null }
  const renderer = new BrowserWindow().webContents
  const send = vi.spyOn(renderer, 'send')
  Object.defineProperties(renderer, { mainFrame: { value: frame }, focusedFrame: { value: frame } })
  const window = new BrowserWindow()
  const titlebar = window.webContents
  Object.defineProperty(titlebar, 'mainFrame', { value: { url: 'file:///titlebar.html' } })
  const shortcuts = installDesktopShortcuts(
    () => window, () => renderer,
    url => new URL(url).origin === 'http://127.0.0.1:42444', userData, 'windows', () => {},
    () => ({ revision: 0, blocked: false }),
  )
  shortcuts.attach(window)
  onTestFinished(() => { shortcuts.dispose() })
  const loadingInput = { preventDefault: vi.fn(), defaultPrevented: false }
  renderer.emit('before-input-event', loadingInput, { type: 'keyDown', code: 'KeyA', key: 'a', modifiers: [],
    control: false, alt: false, shift: false, meta: false, isComposing: false, isAutoRepeat: false })
  expect(loadingInput.preventDefault).not.toHaveBeenCalled()
  const handlers = new Map<string, (event: { sender: object; senderFrame: object }, value: unknown) => Promise<ShortcutConfigSnapshot>>(
    ipc.handle.mock.calls.map(([channel, handler]) => [channel, handler]),
  )
  const get = handlers.get(DESKTOP_IPC.shortcutsGet)!
  await expect(get({ sender: titlebar, senderFrame: titlebar.mainFrame }, [])).rejects.toThrow('rejected sender')
  frame.url = 'https://other.example/app'
  await expect(get({ sender: renderer, senderFrame: frame }, [])).rejects.toThrow('rejected sender')
  frame.url = 'http://127.0.0.1:42444/app'
  const snapshot = await get({ sender: renderer, senderFrame: frame }, [])
  expect(snapshot.status).toBe('ready')
  expect(send).toHaveBeenCalledWith(DESKTOP_IPC.shortcutsChanged, snapshot)
})

afterEach(() => { vi.clearAllMocks() })

function desktopDefaults(binding: ShortcutBinding): ShortcutDefinition['defaults'] {
  return { 'desktop:macos': binding, 'desktop:windows': binding, 'desktop:linux': binding }
}

async function fixture(platform: 'macos' | 'windows' | 'linux') {
  const root = await mkdtemp(join(tmpdir(), 'dsh-keyboard-'))
  onTestFinished(async () => { await rm(root, { recursive: true, force: true }) })
  const window = new BrowserWindow()
  const contents = window.webContents
  const frame = contents.mainFrame
  Object.defineProperty(frame, 'url', { value: 'http://127.0.0.1:42444/' })
  const send = vi.spyOn(contents, 'send')
  const menuShortcuts = vi.spyOn(contents, 'setIgnoreMenuShortcuts')
  const isFocused = vi.spyOn(window, 'isFocused')
  const isEnabled = vi.spyOn(window, 'isEnabled')
  const updateMenu = vi.fn()
  let overlayInput = { revision: 0, blocked: false }
  const keyboard = installDesktopShortcuts(() => window, () => contents,
    url => new URL(url).origin === 'http://127.0.0.1:42444', root, platform, updateMenu, () => overlayInput)
  keyboard.attach(window)
  onTestFinished(() => { keyboard.dispose() })
  const handlers = new Map<string, (...args: unknown[]) => unknown>(ipc.handle.mock.calls.map(([channel, handler]) => [channel, handler]))
  const call = async <T>(channel: string, ...args: unknown[]): Promise<T> =>
    await handlers.get(channel)!({ sender: contents, senderFrame: frame }, ...args) as T
  const definitions: readonly ShortcutDefinition[] = [
    { id: 'sidebar.left.toggle' as ShortcutCommandId, defaults: desktopDefaults({ code: 'KeyB', modifiers: ['primary'] }) },
  ]
  return { keyboard, contents, call, definitions, updateMenu, send, menuShortcuts, isFocused, isEnabled,
    blockOverlay: (blocked: boolean) => { overlayInput = { blocked, revision: overlayInput.revision + 1 } },
  }
}

it.each([
  ['macos', 'Command+,'],
  ['windows', 'Control+,'],
  ['linux', 'Control+,'],
] as const)('builds and updates %s Settings menu availability, accelerator, and guards', async (platform, expectedAccelerator) => {
  const f = await fixture(platform)
  const initialMenu = f.keyboard.settingsMenuItem('Settings…')
  expect(initialMenu).toMatchObject({ id: 'dsh-settings-open', label: 'Settings…', enabled: false })
  expect(initialMenu).not.toHaveProperty('accelerator')
  await f.call<ShortcutConfigSnapshot>(DESKTOP_IPC.shortcutsGet, f.definitions)
  expect(f.updateMenu).toHaveBeenCalledOnce()
  expect(f.keyboard.settingsMenuItem('Settings…').enabled).toBe(false)

  const settingsDefinition: ShortcutDefinition = {
    id: 'settings.open' as ShortcutCommandId,
    defaults: desktopDefaults({ code: 'Comma', modifiers: ['primary'] }),
  }
  const initial = await f.call<ShortcutConfigSnapshot>(DESKTOP_IPC.shortcutsGet, [...f.definitions, settingsDefinition])
  expect(f.updateMenu).toHaveBeenCalledTimes(2)
  expect(f.keyboard.settingsMenuItem('Settings…')).toMatchObject({
    id: 'dsh-settings-open', label: 'Settings…', enabled: true, accelerator: expectedAccelerator,
  })

  const meta = platform === 'macos'
  f.contents.emit('before-input-event', { preventDefault: vi.fn() }, {
    type: 'keyDown', code: 'KeyW', key: ',', modifiers: [meta ? 'meta' : 'control'],
    meta, control: !meta, alt: false, shift: false, isAutoRepeat: false, isComposing: false,
  })
  expect(f.menuShortcuts).toHaveBeenLastCalledWith(true)

  let currentRevision = initial.revision
  if (platform === 'windows') {
    const metaSaved = await f.call<ShortcutSaveResult>(DESKTOP_IPC.shortcutsEdit,
      { type: 'set', id: 'settings.open', binding: { code: 'Comma', modifiers: ['meta'] } }, currentRevision)
    expect(metaSaved.status).toBe('saved')
    currentRevision = metaSaved.snapshot.revision
    expect(f.keyboard.settingsMenuItem('Settings…').accelerator).toBe('Super+,')
  }

  const unbound = await f.call<ShortcutSaveResult>(DESKTOP_IPC.shortcutsEdit,
    { type: 'set', id: 'settings.open', binding: null }, currentRevision)
  expect(unbound.status).toBe('saved')
  expect(f.updateMenu).toHaveBeenCalledTimes(platform === 'windows' ? 4 : 3)
  const unboundMenu = f.keyboard.settingsMenuItem('Settings…')
  expect(unboundMenu).toMatchObject({ enabled: true })
  expect(unboundMenu).not.toHaveProperty('accelerator')

  let activeRevision = unbound.snapshot.revision
  if (platform !== 'linux') {
    const chorded = await f.call<ShortcutSaveResult>(DESKTOP_IPC.shortcutsEdit,
      { type: 'set', id: 'settings.open', binding: { code: 'KeyG', secondCode: 'KeyS', modifiers: [] } }, activeRevision)
    expect(chorded.status).toBe('saved')
    activeRevision = chorded.snapshot.revision
    const chordedMenu = f.keyboard.settingsMenuItem('Settings…')
    expect(chordedMenu).toMatchObject({ enabled: true })
    expect(chordedMenu).not.toHaveProperty('accelerator')
  }

  const focusWindow = vi.fn()
  f.isFocused.mockReturnValue(false)
  f.send.mockClear()
  ;(f.keyboard.settingsMenuItem('Settings…').click as () => void)()
  expect(f.send).not.toHaveBeenCalled()

  ;(f.keyboard.settingsMenuItem('Settings…', false, focusWindow).click as () => void)()
  expect(focusWindow).not.toHaveBeenCalled()
  expect(f.send).not.toHaveBeenCalled()

  ;(f.keyboard.settingsMenuItem('Settings…', true, focusWindow).click as () => void)()
  expect(focusWindow).toHaveBeenCalledOnce()
  expect(f.send).toHaveBeenCalledExactlyOnceWith(DESKTOP_IPC.shortcutsInput, {
    kind: 'menu', commandId: 'settings.open', revision: activeRevision,
  })

  await f.call(DESKTOP_IPC.shortcutsRecording, true)
  focusWindow.mockClear()
  f.send.mockClear()
  ;(f.keyboard.settingsMenuItem('Settings…', true, focusWindow).click as () => void)()
  expect(focusWindow).not.toHaveBeenCalled()
  expect(f.send).not.toHaveBeenCalled()
  await f.call(DESKTOP_IPC.shortcutsRecording, false)

  f.isEnabled.mockReturnValue(false)
  ;(f.keyboard.settingsMenuItem('Settings…', true, focusWindow).click as () => void)()
  expect(focusWindow).not.toHaveBeenCalled()
  expect(f.send).not.toHaveBeenCalled()
  f.isEnabled.mockReturnValue(true)

  f.blockOverlay(true)
  ;(f.keyboard.settingsMenuItem('Settings…', true, focusWindow).click as () => void)()
  expect(focusWindow).not.toHaveBeenCalled()
  expect(f.send).not.toHaveBeenCalled()
  f.blockOverlay(false)

  await f.call<ShortcutConfigSnapshot>(DESKTOP_IPC.shortcutsGet, f.definitions)
  expect(f.keyboard.settingsMenuItem('Settings…').enabled).toBe(false)
})
