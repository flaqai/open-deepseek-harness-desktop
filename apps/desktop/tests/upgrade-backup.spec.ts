import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, expect, it, vi } from 'vitest'
import { backupBeforeWorkspaceUpgrade } from '../src/upgrade-backup.ts'

const roots: string[] = []
async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'dsh-upgrade-'))
  roots.push(home)
  await mkdir(join(home, 'storages'))
  return home
}
afterEach(async () => {
  for (const path of roots.splice(0)) await rm(path, { recursive: true, force: true })
})

it('does not prompt on clean install', async () => {
  const choice = vi.fn(async () => false)
  expect(await backupBeforeWorkspaceUpgrade(await fixture(), choice)).toBeUndefined()
  expect(choice).not.toHaveBeenCalled()
})

it.each([true, false])('publishes verified backup once, full=%s', async (full) => {
  const home = await fixture()
  const choice = vi.fn(async () => full)
  const files = ['storages/workspace.json', 'storages/schedule.json', 'settings.yaml', 'sessions/log', 'attachments/v1/file']
  await mkdir(join(home, 'sessions'))
  await mkdir(join(home, 'attachments/v1'), { recursive: true })
  for (const file of files) await writeFile(join(home, file), file)
  const dir = await backupBeforeWorkspaceUpgrade(home, choice)
  if (!dir) throw new Error('Missing backup')
  for (const file of files.slice(0, full ? 5 : 3)) expect(await readFile(join(dir, file), 'utf8')).toBe(file)
  if (!full) expect(await readdir(dir)).not.toContain('sessions')
  await backupBeforeWorkspaceUpgrade(home, choice)
  expect(choice).toHaveBeenCalledOnce()
})

it('never publishes partial snapshots or follows links', async () => {
  const home = await fixture()
  await symlink(join(home, 'storages'), join(home, 'sessions'), 'junction')
  await expect(backupBeforeWorkspaceUpgrade(home, async () => true)).rejects.toThrow()
  expect(await readdir(home)).toEqual(expect.arrayContaining(['sessions', 'storages']))
  expect(await readdir(home)).toHaveLength(2)
})

it('captures a configured WAL database while the connection is open', async () => {
  const home = await fixture()
  const path = join(home, 'db.sqlite')
  await writeFile(join(home, 'cordis.patch.yml'), JSON.stringify([{ id: 'storage-sqlite', config: { path } }]))
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA journal_mode=WAL; CREATE TABLE workspace(id); INSERT INTO workspace VALUES(42)')
    const dir = await backupBeforeWorkspaceUpgrade(home, async () => false)
    if (!dir) throw new Error('Missing backup')
    const copy = new DatabaseSync(join(dir, 'storage-0.sqlite'), { readOnly: true })
    try { expect(copy.prepare('SELECT id FROM workspace').get()?.id).toBe(42) } finally { copy.close() }
  } finally { db.close() }
})

it('does not prompt again on a current workspace', async () => {
  const home = await fixture()
  await writeFile(join(home, 'storages/workspace.json'), JSON.stringify({ unit: { name: 'workspace', version: 3 } }))
  const choice = vi.fn(async () => true)
  await backupBeforeWorkspaceUpgrade(home, choice)
  expect(choice).not.toHaveBeenCalled()
})

it('resolves static home paths, rejects unknown expressions and incomplete markers', async () => {
  const home = await fixture()
  const patch = join(home, 'cordis.patch.yml')
  const row = '- id: storage-json\n  config:\n    root: !!js '
  await writeFile(patch, row + 'someUnknownFunction()')
  await expect(backupBeforeWorkspaceUpgrade(home, async () => false)).rejects.toThrow('Cannot confirm')
  await writeFile(patch, row + "dshHomePath('custom')")
  await mkdir(join(home, 'custom'))
  await writeFile(join(home, 'custom/workspace.json'), 'original')
  const snapshot = await backupBeforeWorkspaceUpgrade(home, async () => false)
  if (!snapshot) throw new Error('Expected a snapshot')
  expect(await readFile(join(snapshot, 'storages/workspace.json'), 'utf8')).toBe('original')
  await writeFile(join(snapshot, 'complete.json'), '{}')
  await expect(backupBeforeWorkspaceUpgrade(home, async () => false)).rejects.toThrow('Invalid workspace backup')
})
