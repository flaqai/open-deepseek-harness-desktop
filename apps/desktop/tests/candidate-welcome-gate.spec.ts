import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { CandidateWelcomeGate } from '../src/candidate-welcome-gate.ts'

describe('candidate welcome gate', () => {
  it('uses transaction readiness after candidate selection has been cleared for activation', async () => {
    const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
    const call = main.match(/candidateWelcomeGate\.serverReady\(([^\n]+), \{/u)?.[1]
    expect(main).toContain('const verifying = desktopMutations.awaitingReadiness')
    expect(call).toBe('url, verifying')
  })

  it('loads the Harness client for first-start verification before opening welcome', async () => {
    const events: string[] = []
    const gate = new CandidateWelcomeGate()
    await gate.serverReady('http://127.0.0.1:1234/', true, {
      loadClient: async (url) => { events.push(`client:${url}`) },
      openWelcome: async (url) => { events.push(`welcome:${url}`) },
    })
    expect(events).toEqual(['client:http://127.0.0.1:1234/'])
    await gate.committed()
    expect(events).toEqual(['client:http://127.0.0.1:1234/', 'welcome:http://127.0.0.1:1234/'])
  })

  it('opens welcome immediately without a candidate and never reopens it on commit', async () => {
    const events: string[] = []
    const gate = new CandidateWelcomeGate()
    await gate.serverReady('http://127.0.0.1:1234/', false, {
      loadClient: async () => { events.push('client') },
      openWelcome: async () => { events.push('welcome') },
    })
    await gate.committed()
    expect(events).toEqual(['welcome'])
  })

  it('discards the pending welcome after rollback', async () => {
    const events: string[] = []
    const gate = new CandidateWelcomeGate()
    await gate.serverReady('http://127.0.0.1:1234/', true, {
      loadClient: async () => { events.push('client') },
      openWelcome: async () => { events.push('welcome') },
    })
    gate.rolledBack()
    await gate.committed()
    expect(events).toEqual(['client'])
  })
})

it.each([true, false])('loads the workspace once across welcome and commit (candidate=%s)', async (candidate) => {
  const gate = new CandidateWelcomeGate()
  const events: string[] = []
  const actions = {
    loadClient: async () => { events.push('loadURL') },
    openWelcome: async (_url: string, ensureLoaded: () => Promise<void>) => {
      events.push('welcome')
      await ensureLoaded()
      await ensureLoaded()
    },
  }
  await gate.serverReady('http://127.0.0.1:1234/', candidate, actions)
  await gate.committed()
  await gate.committed()
  expect(events).toEqual(candidate ? ['loadURL', 'welcome'] : ['welcome', 'loadURL'])
  await gate.serverReady('http://127.0.0.1:1234/', false, actions)
  expect(events.filter(event => event === 'loadURL')).toHaveLength(2)
})
