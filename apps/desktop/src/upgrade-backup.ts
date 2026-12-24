/** Protect older workspaces before either the regular or recovery Host can upgrade them. */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { parseDocument } from 'yaml'

async function info(path: string) {
  return lstat(path).catch((error: unknown) => {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error
    return undefined
  })
}

async function digest(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

const patches = ['cordis.patch.yml', 'profiles/web/cordis.patch.yml']

async function storagePaths(home: string) {
  const databases = new Set<string>()
  let root = join(home, 'storages')
  for (const file of patches) {
    const path = join(home, file)
    if (!await info(path)) continue
    const doc = parseDocument(await readFile(path, 'utf8'), {
      // Resolve only literal home-relative paths. Never evaluate executable configuration.
      customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => {
        const part = /^dshHomePath\((['"])([a-zA-Z0-9_./-]+)\1\)$/u.exec(value)?.[2]
        return part && !part.split('/').includes('..') ? join(home, part) : { expression: true }
      } }],
    })
    if (doc.errors.length) throw new Error('Invalid storage configuration')
    const rows: unknown = doc.toJS({ maxAliasCount: 50 })
    const seen = new Set<object>()
    const inspect = (item: unknown): void => {
      if (!item || typeof item !== 'object' || seen.has(item)) return
      seen.add(item)
      if (Array.isArray(item)) { item.forEach(inspect); return }
      const row = item as { id?: string; name?: string; config?: { path?: unknown; root?: unknown }; insert?: unknown }
      if (row.insert) inspect(row.insert)
      const sqlite = row.id === 'storage-sqlite' || row.name === '@deepseek-ai/dsh-storage-sqlite'
      const json = row.id === 'storage-json' || row.name === '@deepseek-ai/dsh-storage-json'
      if (!sqlite && !json) return
      const target = sqlite ? row.config?.path : row.config?.root
      if (target === undefined || target === ':memory:') return
      if (typeof target !== 'string' || !isAbsolute(target)) throw new Error('Cannot confirm custom storage location')
      if (sqlite) databases.add(resolve(target))
      else root = resolve(target)
    }
    inspect(rows)
  }
  return { root, databases: [...databases] }
}

/** Snapshot existing installations once, publishing only a complete verified directory.
 * @param home Active data directory before launching the Host.
 * @param chooseFull Ask whether to include conversation logs and attachments.
 * @returns The newly published backup directory, if migration was needed.
 */
export async function backupBeforeWorkspaceUpgrade(home: string, chooseFull: () => Promise<boolean>): Promise<string | undefined> {
  const target = join(home, 'before-workspace-v3')
  const previous = await info(target)
  if (previous) {
    if (!previous.isDirectory() || previous.isSymbolicLink()
      || !(await info(join(target, 'complete.json')))?.isFile()) throw new Error('Incomplete workspace backup')
    const record = JSON.parse(await readFile(join(target, 'complete.json'), 'utf8')) as {
      full?: unknown
      hashes?: unknown
      root?: unknown
      databases?: unknown
    }
    if (typeof record.full !== 'boolean' || typeof record.root !== 'string' || !Array.isArray(record.databases)
      || !record.hashes || typeof record.hashes !== 'object' || Array.isArray(record.hashes)) {
      throw new Error('Invalid workspace backup record')
    }
    return undefined
  }
  const { root, databases } = await storagePaths(home)
  const files = ['workspace.json', 'schedule.json']
  const old = await Promise.all([...files.map(name => join(root, name)), ...databases, join(home, 'sessions')].map(info))
  if (!old.some(Boolean)) return undefined
  if (!databases.length && old[0]?.isFile()) {
    let current = true
    for (const [index, file] of files.entries()) {
      if (!old[index]) continue
      try {
        const data = JSON.parse(await readFile(join(root, file), 'utf8')) as { unit?: { version?: number } }
        if (data.unit?.version !== 3) current = false
      } catch { current = false }
    }
    if (current) return undefined
  }
  const full = await chooseFull()
  const tmp = await mkdtemp(join(home, '.workspace-backup-'))
  const hashes: Record<string, string> = {}
  const save = async (source: string, name: string, optional = false): Promise<void> => {
    const before = await info(source)
    if (!before) {
      if (optional) return
      throw new Error('Backup source changed')
    }
    if (before.isSymbolicLink()) throw new Error('Cannot back up a linked data source')
    if (before.isDirectory()) {
      for (const entry of await readdir(source)) await save(join(source, entry), join(name, entry))
      return
    }
    if (!before.isFile()) throw new Error('Unsupported backup source')
    const out = join(tmp, name)
    await mkdir(dirname(out), { recursive: true, mode: 0o700 })
    await copyFile(source, out)
    await chmod(out, 0o600)
    const sum = await digest(out)
    if (sum !== await digest(source)) throw new Error('Backup verification failed')
    hashes[name] = sum
  }
  try {
    for (const name of files) await save(join(root, name), join('storages', name), true)
    for (const file of [...patches, 'settings.yaml', '.agent-presets', 'profiles/web/package.json']) await save(join(home, file), file, true)
    for (const [index, path] of databases.entries()) {
      const source = await info(path)
      if (!source) continue
      if (!source.isFile()) throw new Error('Unsupported SQLite source')
      const { DatabaseSync, backup } = await import('node:sqlite')
      const name = 'storage-' + String(index) + '.sqlite'
      const out = join(tmp, name)
      const db = new DatabaseSync(path, { readOnly: true })
      try { await backup(db, out) } finally { db.close() }
      const copy = new DatabaseSync(out, { readOnly: true })
      try {
        if (copy.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok') throw new Error('Invalid SQLite backup')
      } finally { copy.close() }
      hashes[name] = await digest(out)
    }
    if (full) {
      await save(join(home, 'sessions'), 'sessions', true)
      await save(join(home, 'attachments/v1'), 'attachments/v1', true)
    }
    await writeFile(join(tmp, 'complete.json'), JSON.stringify({ full, root, databases, hashes }), { mode: 0o600 })
    await rename(tmp, target)
    return target
  } catch (error) {
    await rm(tmp, { recursive: true, force: true })
    throw error
  }
}
