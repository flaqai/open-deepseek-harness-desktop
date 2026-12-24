import { describe, expect, it, vi } from 'vitest'
import type { ISessions, SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { SafeMode } from '../src/client/safe-mode.ts'

const incident = { incidentId: 'repair-request', isolated: false, message: 'sanitized summary' }
const id = 'repair-session' as SessionId
function fixture(options: { sessionId?: string; accepted?: boolean; isolated?: boolean } = {}) {
  const bridge = {
    getContext: vi.fn(async (): Promise<(typeof incident & typeof options) | null> => ({ ...incident, ...options })),
    record: vi.fn(async () => {}),
    returnToDiagnostics: vi.fn(async () => {}),
    recheck: vi.fn(async () => 'checked'),
  }
  const prompt = vi.fn(async () => ({ ok: true }))
  const preset = vi.fn(() => 'desktop-repair')
  const reference = { ready: Promise.resolve({ session: { prompt, projections: {
    faceOf: () => ({ getSnapshot: preset }),
  } } }) } as unknown as SessionReference
  const create = vi.fn(async () => id)
  const sessions: Pick<ISessions, 'using' | 'create'> = {
    create, using: async (target, _options, operation) => {
      expect(target).toBe(id)
      return await operation(reference)
    },
  }
  const navigation = { openSession: vi.fn() }
  const stop = new AbortController()
  const safe = new SafeMode(bridge, sessions, navigation, stop.signal)
  const load = vi.fn(async () => ({ routable: true }))
  safe.bindModels({ directoryFor: () => ({ load }) })
  return { safe, prompt, create, bridge, navigation, load, preset, stop }
}

describe('desktop repair session', () => {
  it('leaves ordinary startup alone', async () => {
    const { bridge, safe, create } = fixture()
    bridge.getContext.mockResolvedValue(null)
    expect(await safe.initialize()).toBe(false)
    expect(create).not.toHaveBeenCalled()
    expect(safe.state.getSnapshot()).toBeNull()
  })
  it('persists the dedicated target before admission and opens it without resending', async () => {
    const { safe, create, bridge, navigation, prompt } = fixture({ isolated: true })
    expect(await safe.initialize()).toBe(true)
    expect(create).toHaveBeenCalledWith({ agentPreset: 'desktop-repair' })
    expect(bridge.record.mock.invocationCallOrder[0]).toBeLessThan(prompt.mock.invocationCallOrder[0]!)
    expect(prompt).toHaveBeenCalledWith([{ type: 'text', text: incident.message }], 'queue', expect.any(AbortSignal), incident.incidentId)
    expect(bridge.record).toHaveBeenLastCalledWith(incident.incidentId, id, true)
    expect(safe.state.getSnapshot()).toEqual({ phase: 'accepted', isolated: true, draft: '' })
    await safe.open()
    expect(navigation.openSession).toHaveBeenCalledWith(id)
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(await safe.recheck()).toBe('checked')
    await safe.back()
    expect(bridge.returnToDiagnostics).toHaveBeenCalledOnce()
  })
  it('retains a pending summary without a model and coalesces retries', async () => {
    const { safe, prompt, create, load } = fixture()
    load.mockResolvedValueOnce({ routable: false })
    await safe.initialize()
    expect(safe.state.getSnapshot()).toMatchObject({ draft: incident.message, phase: 'model' })
    expect(prompt).not.toHaveBeenCalled()
    await Promise.all([safe.open(), safe.open()])
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledTimes(1)
  })
  it('reuses the same request on lost acknowledgement and does not resend after confirmed reload', async () => {
    const { safe, prompt, create } = fixture({ sessionId: id })
    prompt.mockRejectedValueOnce(new Error('connection lost'))
    await safe.initialize()
    expect(safe.state.getSnapshot()?.phase).toBe('failed')
    await safe.open()
    expect(create).not.toHaveBeenCalled()
    expect(prompt.mock.calls[0]).toEqual(prompt.mock.calls[1])
    const reload = fixture({ sessionId: id, accepted: true })
    await reload.safe.initialize()
    expect(reload.prompt).not.toHaveBeenCalled()
    expect(reload.navigation.openSession).toHaveBeenCalledWith(id)
  })
  it('does not send to an ordinary session', async () => {
    const { preset, safe, prompt } = fixture({ sessionId: id })
    preset.mockReturnValue('standard')
    await safe.initialize()
    expect(prompt).not.toHaveBeenCalled()
    expect(safe.state.getSnapshot()?.phase).toBe('failed')
  })
  it('cancels pending admission during teardown', async () => {
    const { safe, stop, load, prompt } = fixture()
    load.mockImplementationOnce(async () => { stop.abort(); return { routable: true } })
    await safe.initialize()
    expect(prompt).not.toHaveBeenCalled()
  })
})
