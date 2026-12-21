import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, vi } from 'vitest'
import { ClientBootReadiness } from '../src/client-boot-readiness.ts'
import { ClientPluginRecovery } from '../src/client-plugin-recovery.ts'
import type { DesktopProfileMutationWork } from '../src/desktop-profile-mutation/mutation.ts'

it('holds shell readiness until mount and issues only one recovery handle', async () => {
  const send = vi.fn()
  const isolate = vi.fn(async () => false)
  const gate = new ClientBootReadiness(send, isolate)
  const handle = gate.begin()!
  expect(gate.begin()).toBeUndefined()
  gate.ready('client')
  gate.ready('event-dispatch')
  gate.ready('event-dispatch')
  expect(send).not.toHaveBeenCalled()
  await handle.isolate('font', 'missing')
  await handle.isolate('font', 'missing')
  expect(isolate).toHaveBeenCalledOnce()
  handle.mounted()
  handle.mounted()
  expect(send.mock.calls).toEqual([['client'], ['event-dispatch']])
})

it.each(['success', 'upgrade', 'busy', 'became busy', 'unknown', 'protected', 'rollback'])(
  'isolates a direct external owner safely (%s)', async (scenario) => {
    const home = await mkdtemp(join(tmpdir(), 'desktop-isolation-'))
    const profile = join('profiles', 'web')
    const manifest = join(profile, 'package.json')
    const plugin = join(profile, 'node_modules', 'dsh-font')
    const original = {
      dependencies: { 'dsh-font': '1.1.0', other: '1' },
      dsh: { profile: { bundles: ['other', 'dsh-font'] } },
    }
    const candidate = join(home, 'candidate')
    try {
      await mkdir(join(home, plugin), { recursive: true })
      await writeFile(join(home, manifest), JSON.stringify(original))
      await writeFile(join(home, plugin, 'package.json'), JSON.stringify({ name: 'dsh-font', version: '1.1.0' }))
      const mutation = {
        hasCandidate: false, recoveryRequired: false, awaitingReadiness: scenario === 'upgrade',
        observeHarness: vi.fn(),
        applyManaged: async <T>(work: DesktopProfileMutationWork<T>) => {
          await cp(join(home, profile), join(candidate, profile), { recursive: true })
          const result = await work.run({ home: candidate, write: vi.fn() })
          await work.beforeActivation?.()
          if (scenario === 'rollback') throw new Error('rollback')
          return result
        },
      }
      const disabled = vi.fn(async () => {})
      const idle = vi.fn(async () => scenario !== 'busy')
      if (scenario === 'became busy') idle.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
      const owner = { home, mutation, disabled, idle, current: () => true }
      const recovery = new ClientPluginRecovery()
      const name = scenario === 'unknown' ? 'unlisted' : scenario === 'protected' ? '@deepseek-ai/dsh-client-ui-chat' : 'dsh-font'
      const result = recovery.recover(owner, name, 'missing/client')
      if (scenario === 'rollback' || scenario === 'became busy') await expect(result).rejects.toThrow()
      else expect(await result).toBe(scenario === 'success' || scenario === 'upgrade')
      expect(mutation.observeHarness).toHaveBeenCalledTimes(scenario === 'upgrade' ? 1 : 0)
      expect(disabled).toHaveBeenCalledTimes(scenario === 'success' ? 1 : 0)
      expect(JSON.parse(await readFile(join(home, manifest), 'utf8'))).toEqual(original)
      if (scenario === 'success') {
        expect(JSON.parse(await readFile(join(candidate, manifest), 'utf8'))).toEqual({
          dependencies: original.dependencies, dsh: { profile: { bundles: ['other'] } },
        })
        expect(await readFile(join(candidate, plugin, 'package.json'), 'utf8')).toContain('dsh-font')
        expect(await recovery.recover(owner, name, 'missing/client')).toBe(false)
      }
    } finally { await rm(home, { recursive: true, force: true }) }
  },
)
