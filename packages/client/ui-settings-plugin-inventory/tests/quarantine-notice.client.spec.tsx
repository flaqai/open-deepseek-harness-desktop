// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { QuarantineNoticeItem } from '@deepseek-ai/dsh-host-plugin-inventory/types'
import {
  QuarantineNotice,
  quarantineNotice,
  type QuarantineNoticeProps,
} from '../src/client/QuarantineNotice.tsx'
import { en, type PluginInventoryLocaleKey } from '../src/client/locales.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

const HEALTHY: readonly QuarantineNoticeItem[] = []
const QUARANTINED: readonly QuarantineNoticeItem[] = [{
  quarantineId: '00000000-0000-4000-8000-000000000001',
  packageName: '@linxin666/dsh-client-ui-task-board',
  reason: 'client-module-unavailable',
}]

const t = (key: PluginInventoryLocaleKey): string => en[key]

function props(overrides: Partial<QuarantineNoticeProps> = {}): QuarantineNoticeProps {
  return {
    list: vi.fn(async () => HEALTHY),
    subscribe: () => () => {},
    dismissDependencyHealth: vi.fn(async () => true),
    openDiagnostics: vi.fn(),
    t,
    ...overrides,
  } as QuarantineNoticeProps
}

describe('QuarantineNotice', () => {
  it('does not poll or reread on focus and visibility changes while idle', async () => {
    vi.useFakeTimers()
    const input = props()
    const second = props()
    render(<QuarantineNotice {...input} />)
    render(<QuarantineNotice {...second} />)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(second.list).toHaveBeenCalledOnce()
    fireEvent.focus(window)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(input.list).toHaveBeenCalledOnce()
  })

  it('defers hidden reads and collapses changes during one request into a single fresh read', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const first = Promise.withResolvers<readonly QuarantineNoticeItem[]>()
    const list = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(HEALTHY)
    const subscribe = vi.fn((_refresh: () => void) => vi.fn())
    render(<QuarantineNotice {...props({ list, subscribe })} />)
    const refresh = subscribe.mock.calls[0]![0]
    refresh()
    expect(list).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    refresh()
    refresh()
    expect(list).toHaveBeenCalledOnce()
    await act(async () => { first.resolve(QUARANTINED) })
    expect(list).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('projects only an unacknowledged quarantine repair into a notice', () => {
    expect(quarantineNotice(HEALTHY)).toBeNull()
    expect(quarantineNotice(QUARANTINED)).toMatchObject({
      records: [expect.objectContaining({ packageName: '@linxin666/dsh-client-ui-task-board' })],
    })
  })

  it('shows a restart-time quarantine on the first healthy client render', async () => {
    render(<QuarantineNotice {...props({ list: vi.fn(async () => QUARANTINED) })} />)

    expect(await screen.findByRole('dialog', { name: en['quarantineNotice.title'] })).toBeTruthy()
    expect(screen.getByText('@linxin666/dsh-client-ui-task-board')).toBeTruthy()
    expect(screen.getByText(en['health.quarantine.analysis.client-module-unavailable'])).toBeTruthy()
  })

  it('detects a quarantine created after installation while the client stays open', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce(HEALTHY)
      .mockResolvedValue(QUARANTINED)
    const dispose = vi.fn()
    const subscribe = vi.fn((_refresh: () => void) => dispose)
    const view = render(<QuarantineNotice {...props({ list, subscribe })} />)
    await waitFor(() => { expect(list).toHaveBeenCalledOnce() })
    expect(screen.queryByRole('dialog')).toBeNull()

    subscribe.mock.calls[0]![0]()
    expect(await screen.findByRole('dialog', { name: en['quarantineNotice.title'] })).toBeTruthy()
    view.unmount()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('acknowledges the notice without removing the durable quarantine record', async () => {
    const dismissDependencyHealth = vi.fn(async () => true)
    render(<QuarantineNotice {...props({
      list: vi.fn(async () => QUARANTINED),
      dismissDependencyHealth,
    })} />)
    fireEvent.click(await screen.findByText(en['quarantineNotice.dismiss']))

    await waitFor(() => {
      expect(dismissDependencyHealth).toHaveBeenCalledWith({ profile: 'web' })
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('acknowledges before opening the existing Diagnostics section', async () => {
    const dismissDependencyHealth = vi.fn(async () => true)
    const openDiagnostics = vi.fn()
    render(<QuarantineNotice {...props({
      list: vi.fn(async () => QUARANTINED),
      dismissDependencyHealth,
      openDiagnostics,
    })} />)
    fireEvent.click(await screen.findByRole('button', { name: en['quarantineNotice.openDiagnostics'] }))

    expect(openDiagnostics).toHaveBeenCalledOnce()
    await waitFor(() => { expect(dismissDependencyHealth).toHaveBeenCalledWith({ profile: 'web' }) })
  })

  it('restores the notice when its acknowledgement cannot be saved', async () => {
    const dismissDependencyHealth = vi.fn(async () => { throw new Error('offline') })
    render(<QuarantineNotice {...props({
      list: vi.fn(async () => QUARANTINED),
      dismissDependencyHealth,
    })} />)
    fireEvent.click(await screen.findByText(en['quarantineNotice.dismiss']))

    expect((await screen.findByRole('alert')).textContent).toBe(en['quarantineNotice.dismissFailed'])
    expect(screen.getByRole('dialog', { name: en['quarantineNotice.title'] })).toBeTruthy()
  })
})
