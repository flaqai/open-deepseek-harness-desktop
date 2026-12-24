import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { backupRepairSettings, openRepairBridge, RepairReceipt } from '../src/recovery-agent.ts'

const folders: string[] = []
async function temporaryHome() {
  const path = await mkdtemp(join(tmpdir(), 'dsh-safe-test-'))
  folders.push(path)
  return path
}
afterEach(async () => {
  for (const path of folders.splice(0)) await rm(path, { recursive: true, force: true })
})

it('resumes the same pending first turn and never regresses a positive receipt', async () => {
  const dir = await temporaryHome()
  const store = new RepairReceipt(dir, dir)
  const first = await store.begin('private diagnostic', false)
  await store.record(first.incidentId, 'session-one', false, false)
  const next = new RepairReceipt(dir, dir)
  const current = await next.begin('private diagnostic', false)
  expect(current).toMatchObject({ incidentId: first.incidentId, sessionId: 'session-one', accepted: false })
  await next.record(first.incidentId, 'session-one', true, false)
  await next.record(first.incidentId, 'session-one', false, false)
  await expect(next.record(first.incidentId, 'session-other', true, false)).rejects.toThrow()
  expect((await next.begin('private diagnostic', false)).accepted).toBe(true)
  const [file] = await readdir(dir)
  expect(await readFile(join(dir, file!), 'utf8')).not.toContain('private diagnostic')
  await next.clear()
  expect((await next.begin('private diagnostic', false)).incidentId).not.toBe(first.incidentId)
})

it('does not reuse a temporary conversation after its isolated runtime was removed', async () => {
  const dir = await temporaryHome()
  const store = new RepairReceipt(dir, dir)
  const first = await store.begin('failure', true)
  await store.record(first.incidentId, 'session-one', true, true)
  expect((await store.begin('failure', true)).sessionId).toBeUndefined()
  expect(await readdir(dir)).toEqual([])
})

it('saves settings privately without changing the original', async () => {
  const dir = await temporaryHome()
  await writeFile(join(dir, 'settings.yaml'), 'example: test')
  await backupRepairSettings(dir)
  const folder = (await readdir(dir)).find(name => name.startsWith('settings-backup-'))
  expect(await readFile(join(dir, folder!, 'settings.yaml'), 'utf8')).toEqual('example: test')
  expect(await readFile(join(dir, 'settings.yaml'), 'utf8')).toEqual('example: test')
})

it('accepts only authorized fixed operations and serializes them', async () => {
  const entered = Promise.withResolvers<undefined>()
  const pending = Promise.withResolvers<string>()
  const actions: string[] = []
  const bridge = await openRepairBridge(async (action) => {
    actions.push(action)
    entered.resolve(undefined)
    return pending.promise
  })
  try {
    const { DSH_DESKTOP_REPAIR_URL: url, DSH_DESKTOP_REPAIR_TOKEN: token } = bridge.environment
    const send = (data: unknown, headers: Record<string, string> = {}) => fetch(url, {
      method: 'POST', body: JSON.stringify(data), headers: { authorization: 'Bearer ' + token, ...headers },
    })
    expect((await send({ action: 'repair' }, { authorization: '' })).status).toBe(403)
    expect((await send({ action: 'repair' }, { origin: 'https://example.com' })).status).toBe(403)
    expect((await send({ action: 'repair', path: 'unexpected' })).status).toBe(400)
    expect((await send({ action: 'other' })).status).toBe(400)
    const first = send({ action: 'verify' })
    await entered.promise
    expect((await send({ action: 'rollback' })).status).toBe(409)
    pending.resolve('done')
    expect(await (await first).json()).toEqual({ message: 'done' })
    expect(actions).toEqual(['verify'])
  } finally { bridge.close() }
})
