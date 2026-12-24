// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type {
  CommunityFeedbackBridge, DesktopBridge, DesktopCliStatus, DesktopDownloadNetworkBridge,
  DesktopReleaseDownloadStatus, DesktopReleaseStatus, DesktopWebStatus,
} from '../src/client/bridge.ts'
import { ManagedProcessesRow } from '../src/client/ManagedProcessesRow.tsx'
import { DesktopShellController } from '../src/client/controller.ts'
import { DesktopPreferencesRow, type DesktopPreferencesRowProps } from '../src/client/DesktopPreferencesRow.tsx'
import { DesktopAboutSection, type DesktopAboutSectionProps } from '../src/client/DesktopAboutSection.tsx'
import { DesktopUpdateBadge, type DesktopUpdateBadgeProps } from '../src/client/DesktopUpdateBadge.tsx'
import {
  DesktopSidebarUpdateButton, type DesktopSidebarUpdateButtonProps,
} from '../src/client/DesktopSidebarUpdateButton.tsx'
import {
  DesktopBrowserReturnButton, type DesktopBrowserReturnButtonProps,
} from '../src/client/DesktopBrowserReturnButton.tsx'
import {
  DesktopLogDirectoryAction, type DesktopLogDirectoryActionProps,
} from '../src/client/DesktopLogDirectoryAction.tsx'
import { DesktopDownloadProgress, type DesktopDownloadProgressProps } from '../src/client/DesktopDownloadProgress.tsx'
import { en } from '../src/client/locales.ts'
import { DownloadNetworkSettings } from '../src/client/DownloadNetworkSettings.tsx'
import { DownloadNetworkProjection } from '../src/client/download-network-projection.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const t = ((key: string, params?: Record<string, string | number>) => {
  let value = (en as Record<string, string>)[key] ?? key
  for (const [name, replacement] of Object.entries(params ?? {})) value = value.replace(`{${name}}`, String(replacement))
  return value
}) as never

const downloadSettings = {
  schema: 'open-dsh-desktop/download-network/v1' as const, revision: 0,
  application: { source: 'github' as const, proxy: { mode: 'system' as const, passwordSet: false } },
  npm: { registry: 'npmmirror' as const, proxy: { mode: 'existing' as const, passwordSet: false } },
  github: { download: 'original' as const, proxy: { mode: 'existing' as const, passwordSet: false } },
}

function createDownloadNetworkBridge() {
  const update = vi.fn(() => Promise.resolve({ ...downloadSettings, revision: 1 }))
  const bridge: DesktopDownloadNetworkBridge = {
    get: () => Promise.resolve(downloadSettings), update,
    reset: () => Promise.resolve(downloadSettings), getTestStatus: () => Promise.resolve({ phase: 'idle' }),
    test: target => Promise.resolve({ phase: 'succeeded', target, stage: 'metadata', elapsedMs: 12 }),
    onSettings: () => () => {}, onTestStatus: () => () => {},
  }
  return { bridge, update }
}

function setup(releaseStatus: DesktopReleaseStatus = {
  phase: 'available', currentVersion: '0.1.0-rc.7', latestVersion: '0.1.0-rc.8',
  tagName: 'dsh-v0.1.0-rc.8',
  publishedAt: '2026-08-20T00:00:00Z', releaseUrl: 'https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/dsh-v0.1.0-rc.8',
}, commandLine: DesktopCliStatus = {
  phase: 'uninstalled', commandPath: '/desktop/cli/bin/dsh', dataHome: '/desktop/dsh-home',
}, downloadStatus: DesktopReleaseDownloadStatus = { phase: 'idle' }, desktopWebStatus: DesktopWebStatus = {
  phase: 'ready',
}, platform: 'darwin' | 'win32' | 'linux' = 'darwin', packaged = true, windowsArm64MigrationAvailable = false) {
  const updatePreferences = vi.fn((patch: Record<string, unknown>) => Promise.resolve({
    summonShortcut: typeof patch.summonShortcut === 'string' ? patch.summonShortcut : '',
    closeBehavior: patch.closeBehavior === 'quit' ? 'quit' as const : 'tray' as const,
    notificationsEnabled: patch.notificationsEnabled !== false,
    launchAtLoginEnabled: patch.launchAtLoginEnabled === true,
    openBrowserOnStartup: patch.openBrowserOnStartup === true,
    backgroundUpdateDownloadEnabled: patch.backgroundUpdateDownloadEnabled === true,
  }))
  const openDownload = vi.fn(() => Promise.resolve({ error: '' }))
  const startDownload = vi.fn(() => Promise.resolve({
    phase: 'ready' as const, version: '0.1.0-rc.8', fileName: 'DeepSeek-Harness-macos-arm64.dmg',
  }))
  const cancelDownload = vi.fn(() => Promise.resolve({ phase: 'cancelled' as const, version: '0.1.0-rc.8' }))
  const downloadWindowsArm64 = vi.fn(async (): Promise<DesktopReleaseDownloadStatus> => ({
    phase: 'ready', version: '0.1.0-rc.8', fileName: 'DeepSeek-Harness-windows-arm64.exe',
  }))
  const installWindowsUpdate = vi.fn(async () => 'blocked' as const)
  const openInstaller = vi.fn(() => Promise.resolve({ error: '' }))
  const openDesktopWeb = vi.fn(() => Promise.resolve({ opened: true as const, hidden: true }))
  const enterRecoveryMode = vi.fn(() => Promise.resolve({ entered: true as const }))
  const openDataHomeChooser = vi.fn(() => Promise.resolve({ restarting: false }))
  const installCommandLine = vi.fn(() => Promise.resolve({
    phase: 'installed' as const, commandPath: '/desktop/cli/bin/dsh', dataHome: '/desktop/dsh-home',
  }))
  let downloadListener: ((value: DesktopReleaseDownloadStatus) => void) | undefined
  const bridge: DesktopBridge = {
    shell: {
      getCapabilities: () => Promise.resolve({
        runtimeKind: 'local',
        platform, packaged, windowsArm64MigrationAvailable, silentUpdateAvailable: platform === 'win32' && packaged,
        desktopVersion: '0.1.7-rc.2', harnessVersion: '0.2.0-rc.2', launchAtLoginAvailable: true, sourceUpdateAvailable: false,
        commandLineAvailable: true, developmentRecoveryAvailable: !packaged,
      }),
      getDataHome: () => Promise.resolve({
        activePath: '/desktop/dsh-home', activeKind: 'desktop' as const,
        desktopPath: '/desktop/dsh-home', officialPath: '/home/user/.dsh',
        officialAvailable: true, managedExternally: false,
      }),
      openDataHomeChooser,
      getPreferences: () => Promise.resolve({
        summonShortcut: '', closeBehavior: 'tray', notificationsEnabled: true, launchAtLoginEnabled: false, openBrowserOnStartup: false,
      }),
      updatePreferences,
      onPreferences: () => () => {},
      openLog: vi.fn(),
      openLogDirectory: vi.fn(() => Promise.resolve({ error: '' })),
      openSettingsDocument: vi.fn(() => Promise.resolve({ error: '' })),
      getCommandLine: () => Promise.resolve(commandLine),
      installCommandLine,
      removeCommandLine: vi.fn(() => Promise.resolve({
        phase: 'uninstalled' as const, commandPath: '/desktop/cli/bin/dsh', dataHome: '/desktop/dsh-home',
      })),
      enterRecoveryMode,
      reportReadiness: vi.fn(),
    },
    releases: {
      getStatus: () => Promise.resolve(releaseStatus),
      check: vi.fn(), onStatus: () => () => {}, openDownload,
      getDownloadStatus: () => Promise.resolve(downloadStatus),
      startDownload,
      cancelDownload,
      openInstaller, installWindowsUpdate, downloadWindowsArm64,
      onDownloadStatus: (listener) => { downloadListener = listener; return () => { downloadListener = undefined } },
    },
    desktopWeb: {
      getStatus: () => Promise.resolve(desktopWebStatus),
      open: openDesktopWeb,
      onStatus: () => () => {},
    },
  }
  const controller = new DesktopShellController(bridge)
  controller.start()
  return {
    controller, updatePreferences, openDownload, startDownload, cancelDownload, openInstaller, installWindowsUpdate, downloadWindowsArm64,
    installCommandLine,
    openDataHomeChooser, openDesktopWeb, enterRecoveryMode,
    emitDownload: (value: DesktopReleaseDownloadStatus) => { downloadListener?.(value) },
  }
}

function aboutProps(controller: DesktopShellController, downloadNetwork?: DownloadNetworkProjection): DesktopAboutSectionProps {
  return { controller, downloadNetwork, feedback: undefined, openLink: vi.fn(), t } as DesktopAboutSectionProps
}

describe('desktop shell components', () => {
  it.each([false, true])('shows host-provided core identity without client build metadata (packaged=%s)', async (packaged) => {
    const b = setup(undefined, undefined, undefined, undefined, 'darwin', packaged)
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(await screen.findByText('Desktop version: 0.1.7-rc.2')).toBeTruthy()
    expect(screen.getByText('Harness core version: 0.2.0-rc.2')).toBeTruthy()
    b.controller.dispose()
  })

  it('uses email drafts without an online submission button before service verification', async () => {
    const b = setup()
    const openMail = vi.fn(async () => {})
    const submitFeedback = vi.fn()
    const feedback: CommunityFeedbackBridge = {
      status: vi.fn(async () => ({ enabled: false })), submit: submitFeedback, openMail,
    }
    const openLink = vi.fn(async () => {})
    render(<DesktopAboutSection {...aboutProps(b.controller)} feedback={feedback} openLink={openLink} />)
    expect(await screen.findByText('Desktop version: 0.1.7-rc.2')).toBeTruthy()
    expect(screen.queryByRole('button', { name: en['about.feedback.submit'] })).toBeNull()
    fireEvent.change(screen.getByLabelText(en['about.feedback.subject']), { target: { value: 'Update failed' } })
    fireEvent.change(screen.getByLabelText(en['about.feedback.body']), { target: { value: 'The update button did not respond.' } })
    fireEvent.click(screen.getByRole('button', { name: en['about.feedback.mail'] }))
    await waitFor(() => { expect(openMail).toHaveBeenCalledWith({ kind: 'bug', title: 'Update failed', body: 'The update button did not respond.' }) })
    expect(await screen.findByText(en['about.feedback.mailOpened'])).toBeTruthy()
    expect(screen.queryByText(en['about.feedback.received'])).toBeNull()
    for (const [label, kind] of [[en['about.github'], 'github'], [en['about.cnb'], 'cnb'], [en['about.feedback.issues'], 'issues']]) {
      fireEvent.click(screen.getByRole('button', { name: label! }))
      expect(openLink).toHaveBeenCalledWith(kind)
    }
    expect(submitFeedback).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('preserves the email draft and exposes the address when the email app cannot open', async () => {
    const b = setup()
    const feedback: CommunityFeedbackBridge = {
      status: vi.fn(async () => ({ enabled: false })), submit: vi.fn(),
      openMail: vi.fn(async () => { throw new Error('No email app') }),
    }
    render(<DesktopAboutSection {...aboutProps(b.controller)} feedback={feedback} />)
    await screen.findByText('Desktop version: 0.1.7-rc.2')
    fireEvent.change(screen.getByLabelText(en['about.feedback.body']), { target: { value: 'My feedback draft' } })
    fireEvent.click(screen.getByRole('button', { name: en['about.feedback.mail'] }))
    expect(await screen.findByText(en['about.feedback.mailFailed'])).toBeTruthy()
    expect(screen.getByLabelText<HTMLTextAreaElement>(en['about.feedback.body']).value).toBe('My feedback draft')
    expect(screen.getByText('Email: odsh_hecoococ@163.com')).toBeTruthy()
    expect(screen.queryByText(en['about.feedback.mailOpened'])).toBeNull()
    b.controller.dispose()
  })

  it.each(['received', 'failed', 'rate-limited'] as const)('shows %s only after the service responds and retains the draft', async (status) => {
    const b = setup()
    let resolve!: (result: { status: typeof status }) => void
    const submitFeedback = vi.fn(() => new Promise<{ status: typeof status }>((done) => { resolve = done }))
    const feedback: CommunityFeedbackBridge = {
      status: vi.fn(async () => ({ enabled: true })),
      submit: submitFeedback, openMail: vi.fn(async () => {}),
    }
    render(<DesktopAboutSection {...aboutProps(b.controller)} feedback={feedback} />)
    await screen.findByText('Desktop version: 0.1.7-rc.2')
    fireEvent.change(screen.getByLabelText(en['about.feedback.subject']), { target: { value: 'Update failed' } })
    fireEvent.change(screen.getByLabelText(en['about.feedback.body']), { target: { value: 'The update button did not respond.' } })
    const submit = await screen.findByRole('button', { name: en['about.feedback.submit'] })
    await waitFor(() => { expect(submit.hasAttribute('disabled')).toBe(false) })
    fireEvent.click(submit)
    expect(screen.getByText(en['about.feedback.sending'])).toBeTruthy()
    expect(submit.hasAttribute('disabled')).toBe(true)
    expect(screen.queryByText(en['about.feedback.received'])).toBeNull()
    await act(async () => { resolve({ status }) })
    expect(screen.getByText(en[`about.feedback.${status}`])).toBeTruthy()
    expect(screen.getByLabelText<HTMLTextAreaElement>(en['about.feedback.body']).value).toBe('The update button did not respond.')
    expect(submitFeedback).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bug', title: 'Update failed' }))
    b.controller.dispose()
  })

  it('opens the fixed persistent diagnostic log and permits retry after an error', async () => {
    const openLog = vi.fn()
      .mockResolvedValueOnce({ error: 'permission denied' })
      .mockResolvedValueOnce({ error: '' })
    render(<DesktopLogDirectoryAction {...({ openLog, t } as DesktopLogDirectoryActionProps)} />)

    fireEvent.click(screen.getByRole('button', { name: 'Open diagnostic log' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Could not open the diagnostic log')

    fireEvent.click(screen.getByRole('button', { name: 'Open diagnostic log' }))
    await waitFor(() => { expect(screen.queryByRole('alert')).toBeNull() })
    expect(openLog).toHaveBeenCalledTimes(2)
  })

  it('shows the desktop-owned npm registry choices while market-owned GitHub policy is unavailable', async () => {
    const { bridge, update } = createDownloadNetworkBridge()
    const projection = new DownloadNetworkProjection(bridge)
    projection.start()
    const longT = ((key: string, params?: Record<string, string | number>) => {
      let value = (en as Record<string, string>)[key] ?? key
      for (const [name, replacement] of Object.entries(params ?? {})) {
        value = value.replace(`{${name}}`, String(replacement))
      }
      return `${value} ${'übersetzter langer Text '.repeat(2)}`
    }) as never
    render(<DownloadNetworkSettings projection={projection} t={longT} />)
    expect(await screen.findByText(/Downloads and proxies/u)).toBeTruthy()
    fireEvent.change(screen.getAllByRole('combobox')[0]!, { target: { value: 'cnb' } })
    fireEvent.click(screen.getAllByRole('button', { name: /Save/u })[0]!)
    await waitFor(() => { expect(update).toHaveBeenCalledWith(expect.objectContaining({ target: 'application' })) })
    expect(screen.getAllByRole('button', { name: /Test connection/u })).toHaveLength(2)
    const registries = screen.getAllByRole('combobox').find(select =>
      Array.from(select.querySelectorAll('option')).some(option => option.value === 'npmmirror'))!
    expect((registries as HTMLSelectElement).value).toBe('npmmirror')
    expect(Array.from(registries.querySelectorAll('option')).map(option => option.value))
      .toEqual(['npmmirror', 'npmjs', 'custom'])
    expect(screen.queryByText(/GitHub plugins/u)).toBeNull()
    projection.dispose()
  })

  it('returns from a browser to Desktop and permits retry after failure', async () => {
    const returnToDesktop = vi.fn()
      .mockRejectedValueOnce(new Error('closed'))
      .mockResolvedValueOnce(undefined)
    render(<DesktopBrowserReturnButton {...({
      returnToDesktop, t, wide: true,
    } as DesktopBrowserReturnButtonProps)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Return to Desktop' }))
    await waitFor(() => { expect(screen.getByTitle(/Could not reveal Desktop/u)).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Return to Desktop' }))
    await waitFor(() => { expect(returnToDesktop).toHaveBeenCalledTimes(2) })
  })

  it('shows a quiet header badge only for an available update and opens its settings row', async () => {
    const b = setup()
    const openUpdates = vi.fn()
    render(<DesktopUpdateBadge {...({ controller: b.controller, openUpdates, t } as DesktopUpdateBadgeProps)} />)
    const badge = await screen.findByRole('button', { name: 'Version 0.1.0-rc.8' })
    fireEvent.click(badge)
    expect(openUpdates).toHaveBeenCalledOnce()
    b.controller.dispose()
  })

  it('shows the blue sidebar action only for an available update in wide mode', async () => {
    const b = setup()
    const openUpdates = vi.fn()
    const view = render(<DesktopSidebarUpdateButton {...({
      controller: b.controller, openUpdates, t, wide: true,
    } as DesktopSidebarUpdateButtonProps)} />)
    const action = await screen.findByRole('button', { name: 'Version 0.1.0-rc.8' })
    expect(action.textContent).toBe('Update')
    fireEvent.click(action)
    expect(openUpdates).toHaveBeenCalledOnce()

    view.rerender(<DesktopSidebarUpdateButton {...({
      controller: b.controller, openUpdates, t, wide: false,
    } as DesktopSidebarUpdateButtonProps)} />)
    expect(screen.queryByRole('button', { name: 'Version 0.1.0-rc.8' })).toBeNull()
    b.controller.dispose()
  })

  it('keeps the sidebar update action hidden while no update is available', async () => {
    const b = setup({ phase: 'current', currentVersion: '0.1.0-rc.8' })
    render(<DesktopSidebarUpdateButton {...({
      controller: b.controller, openUpdates: vi.fn(), t, wide: true,
    } as DesktopSidebarUpdateButtonProps)} />)
    await waitFor(() => { expect(b.controller.getSnapshot().release.phase).toBe('current') })
    expect(screen.queryByRole('button')).toBeNull()
    b.controller.dispose()
  })

  it('selects and disables a device-wide summon shortcut', async () => {
    const b = setup()
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    const selector = await screen.findByRole('button', { name: 'Global shortcut' })
    fireEvent.click(selector)
    fireEvent.click(await screen.findByText('⌘⇧Space'))
    await waitFor(() => { expect(selector.textContent).toContain('⌘⇧Space') })
    expect(b.updatePreferences).toHaveBeenCalledWith({ summonShortcut: 'CommandOrControl+Shift+Space' })
    fireEvent.click(selector)
    fireEvent.click(await screen.findByText('Off'))
    await waitFor(() => { expect(selector.textContent).toContain('Off') })
    expect(b.updatePreferences).toHaveBeenCalledWith({ summonShortcut: '' })
    b.controller.dispose()
  })

  it('shows preferences and sends toggle updates', async () => {
    const b = setup()
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    const notifications = await screen.findByRole('switch', { name: 'System notifications' })
    fireEvent.click(notifications)
    await waitFor(() => { expect(b.updatePreferences).toHaveBeenCalledWith({ notificationsEnabled: false }) })
    expect(screen.queryByText('Version 0.1.0-rc.8 is available')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open in browser' }))
    await waitFor(() => { expect(b.openDesktopWeb).toHaveBeenCalledOnce() })
    fireEvent.click(screen.getByRole('switch', { name: 'Open browser after startup' }))
    await waitFor(() => { expect(b.updatePreferences).toHaveBeenCalledWith({ openBrowserOnStartup: true }) })
    b.controller.dispose()
  })

  it('disables the browser handoff while Harness is starting', async () => {
    const b = setup(undefined, undefined, undefined, { phase: 'starting' })
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    const button = await screen.findByRole('button', { name: 'Starting…' })
    expect(button.hasAttribute('disabled')).toBe(true)
    expect(b.openDesktopWeb).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('shows a browser handoff error and permits a manual retry', async () => {
    const b = setup(undefined, undefined, undefined, { phase: 'error', message: 'Browser launch was blocked' })
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    expect(await screen.findByText('Could not open the browser: Browser launch was blocked')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open in browser' }))
    await waitFor(() => { expect(b.openDesktopWeb).toHaveBeenCalledOnce() })
    b.controller.dispose()
  })

  it('does not expose local browser mode on Linux', async () => {
    const b = setup(undefined, undefined, undefined, { phase: 'ready' }, 'linux')
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    await screen.findByText('When closing the window')
    expect(screen.queryByText('Use in a browser')).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Open browser after startup' })).toBeNull()
    b.controller.dispose()
  })

  it('reveals the update row after the settings panel has completed layout', async () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback)
      return frames.length
    }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const b = setup()
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    await screen.findAllByText('Check for updates')
    const updateRegion = screen.getByRole('region', { name: 'Check for updates' })
    const scrollIntoView = vi.fn()
    Object.defineProperty(updateRegion, 'scrollIntoView', { configurable: true, value: scrollIntoView })

    act(() => { b.controller.navigate('updates') })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(b.controller.getSnapshot().menuDestination).toBe('updates')
    act(() => { frames.shift()?.(0) })
    expect(scrollIntoView).not.toHaveBeenCalled()
    act(() => { frames.shift()?.(16) })
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
    expect(b.controller.getSnapshot().menuDestination).toBeUndefined()
    b.controller.dispose()
  })

  it('downloads and opens a verified installer inside About', async () => {
    const b = setup()
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(await screen.findByText('Version 0.1.0-rc.8 is available')).toBeTruthy()
    expect(screen.getByText('Choose Replace when installing. If macOS says the app is in use, quit it completely from the menu bar first.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download in background' }))
    await waitFor(() => { expect(b.startDownload).toHaveBeenCalledOnce() })
    fireEvent.click(screen.getByRole('button', { name: 'Open installer' }))
    await waitFor(() => { expect(b.openInstaller).toHaveBeenCalledOnce() })
    b.controller.dispose()
  })

  it('shows determinate installer progress and permits cancellation', async () => {
    const b = setup(undefined, undefined, {
      phase: 'downloading' as const,
      version: '0.1.0-rc.8',
      fileName: 'DeepSeek-Harness-macos-arm64.dmg',
      transferredBytes: 25,
      totalBytes: 100,
      percent: 25,
    })
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(await screen.findByText('Downloading 25% · 25 B / 100 B')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Installer download progress' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }))
    await waitFor(() => { expect(b.cancelDownload).toHaveBeenCalledOnce() })
    b.controller.dispose()
  })

  it('shows fallback and restart download states while keeping cancellation available', async () => {
    const fallback = setup(undefined, undefined, {
      phase: 'switching', version: '0.1.0-rc.8',
      fileName: 'DeepSeek-Harness-macos-arm64.dmg',
      transferredBytes: 25, totalBytes: 100, resumeFromBytes: 25,
    })
    const fallbackView = render(<DesktopAboutSection {...aboutProps(fallback.controller)} />)
    expect(await screen.findByText('The system network failed. Switching to the fallback channel…')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }))
    await waitFor(() => { expect(fallback.cancelDownload).toHaveBeenCalledOnce() })
    fallback.controller.dispose()
    fallbackView.unmount()

    const restart = setup(undefined, undefined, {
      phase: 'switching', version: '0.1.0-rc.8',
      fileName: 'DeepSeek-Harness-macos-arm64.dmg',
      transferredBytes: 25, totalBytes: 100, resumeFromBytes: 0,
    })
    render(<DesktopAboutSection {...aboutProps(restart.controller)} />)
    expect(await screen.findByText('The fallback channel cannot resume this transfer. Downloading again…')).toBeTruthy()
    restart.controller.dispose()
  })

  it('keeps the update check inside About when the client is current', async () => {
    const b = setup({ phase: 'current', currentVersion: '0.1.0-rc.8' })
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(await screen.findByText('This is the latest version')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeTruthy()
    b.controller.dispose()
  })

  it('toggles simulated current and available update states in development mode', async () => {
    const b = setup({ phase: 'unsupported' })
    const network = createDownloadNetworkBridge()
    const projection = new DownloadNetworkProjection(network.bridge)
    projection.start()
    const openUpdates = vi.fn()
    render(<>
      <DesktopAboutSection {...aboutProps(b.controller, projection)} />
      <DesktopUpdateBadge {...({ controller: b.controller, openUpdates, t } as DesktopUpdateBadgeProps)} />
      <DesktopSidebarUpdateButton {...({
        controller: b.controller, openUpdates, t, wide: true,
      } as DesktopSidebarUpdateButtonProps)} />
    </>)

    expect(await screen.findByText('Development mode: this is the latest version')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Check for updates' }).contains(screen.getAllByText('Application updates')[0]!)).toBe(true)
    fireEvent.change(screen.getAllByRole('combobox')[0]!, { target: { value: 'cnb' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]!)
    await waitFor(() => { expect(network.update).toHaveBeenCalledWith(expect.objectContaining({ target: 'application' })) })
    expect(screen.queryAllByRole('button', { name: 'Version 0.1.1-rc.3' })).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))
    expect(screen.getByText('Development mode: simulated version 0.1.1-rc.3 is available')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Version 0.1.1-rc.3' })).toHaveLength(2)
    fireEvent.click(screen.getByText('Update'))
    expect(openUpdates).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Update now' }))
    expect(screen.getByText('Development mode: this is the latest version')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: 'Version 0.1.1-rc.3' })).toHaveLength(0)
    expect(b.openDownload).not.toHaveBeenCalled()
    projection.dispose()
    b.controller.dispose()
  })

  it('installs and removes the app-owned dsh command', async () => {
    const b = setup()
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Install dsh' }))
    await waitFor(() => { expect(screen.getByText('dsh is installed. Use it from a new terminal window.')).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Check and repair' }))
    await waitFor(() => { expect(b.installCommandLine).toHaveBeenCalledTimes(2) })
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Install dsh' })).toBeTruthy() })
    b.controller.dispose()
  })

  it('shows the dsh setting in development mode without offering a non-functional install action', async () => {
    const b = setup(undefined, {
      phase: 'unsupported', commandPath: '/desktop/cli/bin/dsh', dataHome: '/desktop/development/dsh-home',
    })
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)

    expect(await screen.findByText('dsh terminal command')).toBeTruthy()
    expect(screen.getByText('Development mode does not modify PATH. Install or remove dsh from a packaged app.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Install dsh' })).toBeNull()
    expect(b.installCommandLine).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('opens the startup recovery page only from a development build', async () => {
    const b = setup(undefined, undefined, undefined, undefined, 'darwin', false)
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Enter recovery mode' }))
    await waitFor(() => { expect(b.enterRecoveryMode).toHaveBeenCalledOnce() })
    b.controller.dispose()
  })

  it('requires explicit confirmation before shadowing another dsh command', async () => {
    const b = setup(undefined, {
      phase: 'conflict', commandPath: '/desktop/cli/bin/dsh', dataHome: '/desktop/dsh-home',
      conflictPath: '/usr/local/bin/dsh',
    })
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Install dsh' }))
    expect(screen.getByText('/usr/local/bin/dsh was found. Continuing gives the desktop-managed dsh higher priority without deleting the existing command.')).toBeTruthy()
    expect(b.installCommandLine).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Install anyway' }))
    await waitFor(() => { expect(b.installCommandLine).toHaveBeenCalledWith(true) })
    b.controller.dispose()
  })

  it('opens the shared data-import chooser instead of a second settings modal', async () => {
    const b = setup()
    render(<DesktopPreferencesRow {...({ controller: b.controller, t } as DesktopPreferencesRowProps)} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Switch directory' }))
    await waitFor(() => { expect(b.openDataHomeChooser).toHaveBeenCalledOnce() })
    expect(screen.queryByRole('dialog', { name: 'Switch data directory' })).toBeNull()
    b.controller.dispose()
  })
  it('keeps a main-owned download alive when About unmounts and restores progress on reopening', async () => {
    const b = setup()
    const first = render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    await screen.findByRole('button', { name: 'Download in background' })
    act(() => { b.emitDownload({ phase: 'downloading', version: '0.1.0-rc.8', fileName: 'installer.dmg',
      transferredBytes: 40, totalBytes: 100, percent: 40 }) })
    expect(screen.getByRole('progressbar')).toBeTruthy()
    first.unmount()
    expect(b.cancelDownload).not.toHaveBeenCalled()
    act(() => { b.emitDownload({ phase: 'downloading', version: '0.1.0-rc.8', fileName: 'installer.dmg',
      transferredBytes: 70, totalBytes: 100, percent: 70 }) })
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(screen.getByText('Downloading 70% · 70 B / 100 B')).toBeTruthy()
    act(() => { b.emitDownload({ phase: 'ready', version: '0.1.0-rc.8', fileName: 'installer.dmg' }) })
    expect(screen.getByRole('button', { name: 'Open installer' })).toBeTruthy()
    expect(b.openInstaller).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('offers manual ARM64 migration even after x64 was downloaded and never silently installs the migration', async () => {
    const ready = { phase: 'ready' as const, version: '0.1.0-rc.8', fileName: 'installer.exe' }
    const b = setup(undefined, undefined, ready, undefined, 'win32', true, true)
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    const action = { name: 'Switch to native Windows ARM64' }
    fireEvent.click(await screen.findByRole('button', action))
    expect(screen.getByRole('alert').textContent).toContain('keep using x64')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(b.downloadWindowsArm64).not.toHaveBeenCalled()
    b.downloadWindowsArm64.mockResolvedValueOnce({ phase: 'error', message: 'unavailable' })
    fireEvent.click(screen.getByRole('button', action))
    fireEvent.click(screen.getByRole('button', { name: 'Download native installer' }))
    await screen.findByText(/Could not download the Windows ARM64 installer/)
    fireEvent.click(screen.getByRole('button', action))
    fireEvent.click(screen.getByRole('button', { name: 'Download native installer' }))
    await waitFor(() => { expect(b.controller.getSnapshot().releaseDownload).toMatchObject({ fileName: 'DeepSeek-Harness-windows-arm64.exe' }) })
    expect(b.downloadWindowsArm64).toHaveBeenLastCalledWith('0.1.0-rc.8', 'dsh-v0.1.0-rc.8', 'github')
    expect(screen.queryByRole('button', action)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Install silently and restart' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open installer' })).toBeTruthy()
    await b.controller.installWindowsUpdate()
    expect(b.installWindowsUpdate).not.toHaveBeenCalled()
    expect(b.openInstaller).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('requires explicit confirmation for just this Windows update and keeps manual installation available when busy', async () => {
    const b = setup(undefined, undefined, { phase: 'ready', version: '0.1.0-rc.8', fileName: 'installer.exe' }, undefined, 'win32')
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    const action = () => screen.findByRole('button', { name: 'Install silently and restart' })
    expect(screen.queryByRole('button', { name: 'Switch to native Windows ARM64' })).toBeNull()
    fireEvent.click(await action())
    expect(screen.getByRole('alert').textContent).toContain('0.1.0-rc.8')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(b.installWindowsUpdate).not.toHaveBeenCalled()
    fireEvent.click(await action())
    fireEvent.click(screen.getByRole('button', { name: 'Confirm update' }))
    await screen.findByText(/Automatic installation was skipped/)
    expect(b.installWindowsUpdate).toHaveBeenCalledExactlyOnceWith('0.1.0-rc.8', 'dsh-v0.1.0-rc.8', 'github')
    expect(b.updatePreferences).not.toHaveBeenCalled()
    expect(b.openInstaller).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Open installer' }).hasAttribute('disabled')).toBe(false)
    b.controller.dispose()
  })

  it('persists the background preference without requesting installation', async () => {
    const b = setup()
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    const toggle = await screen.findByRole('switch', { name: 'Automatically download updates in the background' })
    expect(screen.queryByRole('button', { name: 'Install silently and restart' })).toBeNull()
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    await waitFor(() => { expect(b.updatePreferences).toHaveBeenCalledWith({ backgroundUpdateDownloadEnabled: true }) })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(b.openInstaller).not.toHaveBeenCalled()
    b.controller.dispose()
  })

  it('preserves progress and cancellation while metadata is being checked', async () => {
    const b = setup({ phase: 'checking', currentVersion: '0.1.0-rc.7' }, undefined, {
      phase: 'downloading', version: '0.1.0-rc.8', fileName: 'installer.dmg', transferredBytes: 20, totalBytes: 100, percent: 20,
    })
    render(<DesktopAboutSection {...aboutProps(b.controller)} />)
    expect(await screen.findByText('Downloading 20% · 20 B / 100 B')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel download' })).toBeTruthy()
    b.controller.dispose()
  })

})


describe('desktop corner update progress', () => {
  function props(download: DesktopReleaseDownloadStatus, release?: DesktopReleaseStatus): DesktopDownloadProgressProps {
    const b = setup(release, undefined, download)
    const snapshot = { ...b.controller.getSnapshot(), releaseDownload: download,
      release: release ?? { phase: 'checking' as const, currentVersion: '0.1.0-rc.7' } }
    b.controller.dispose()
    return { t, openUpdates: vi.fn(),
      useDesktopUpdate: (select: (value: typeof snapshot) => unknown) => select(snapshot),
    } as DesktopDownloadProgressProps
  }

  it('keeps a determinate download visible outside Settings and opens details without installation', () => {
    const p = props({ phase: 'downloading', version: '0.1.0-rc.8', fileName: 'installer.dmg', percent: 25, transferredBytes: 25, totalBytes: 100 })
    render(<DesktopDownloadProgress {...p} />)
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('25')
    expect(screen.getByText('25%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Downloading update' }))
    expect(p.openUpdates).toHaveBeenCalledOnce()
  })

  it.each(['resolving', 'switching', 'verifying'] as const)('shows indeterminate progress while %s', (phase) => {
    render(<DesktopDownloadProgress {...props({ phase, version: '0.1.0-rc.8', fileName: 'installer.dmg',
      transferredBytes: 0, totalBytes: 100, resumeFromBytes: 0 })} />)
    expect(screen.getByRole('progressbar').hasAttribute('value')).toBe(false)
  })

  it('replaces the progress bar with a ready action without automatically opening the installer', () => {
    const p = props({ phase: 'ready', version: '0.1.0-rc.8', fileName: 'installer.dmg' })
    render(<DesktopDownloadProgress {...p} />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(p.openUpdates).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Update ready' }))
    expect(p.openUpdates).toHaveBeenCalledOnce()
  })

  it.each(['idle', 'unsupported', 'cancelled', 'error'] as const)('does not reserve a corner for %s', (phase) => {
    render(<DesktopDownloadProgress {...props(phase === 'error' ? { phase, message: 'offline' }
      : phase === 'cancelled' ? { phase, version: '0.1.0-rc.8' } : { phase })} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('hides a superseded transfer after confirmed release replacement', () => {
    render(<DesktopDownloadProgress {...props({ phase: 'downloading', version: '0.1.0-rc.8', fileName: 'installer.dmg', percent: 50, transferredBytes: 1, totalBytes: 2 },
      { phase: 'current', currentVersion: '0.1.0-rc.7' })} />)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})

it('pauses hidden process reads and waits for both requests before refreshing', async () => {
  vi.useFakeTimers()
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  const first = Promise.withResolvers<never[]>()
  const bridge = {
    list: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]),
    persistentServices: vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue([]),
    stop: vi.fn(), approvePersistentService: vi.fn(), revokePersistentService: vi.fn(), preparePluginUninstall: vi.fn(),
  }
  try {
    const view = render(<ManagedProcessesRow bridge={bridge} openLog={vi.fn()} t={t} />)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(bridge.list).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(8_000)
    expect(bridge.list).toHaveBeenCalledOnce()
    await act(async () => { first.resolve([]) })
    expect(screen.getByText('offline')).toBeDefined()
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000) })
    expect(screen.queryByText('offline')).toBeNull()
    view.unmount()
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(bridge.list).toHaveBeenCalledTimes(2)
  } finally {
    visibility.mockRestore()
    vi.useRealTimers()
  }
})
