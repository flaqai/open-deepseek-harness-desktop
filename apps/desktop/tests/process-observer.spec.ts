import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { loadProcessObserver } from '../src/process-observer.ts'

async function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'dsh-observer-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  const runtime = join(root, 'node_modules', '@deepseek-ai', 'dsh-subprocess-local')
  mkdirSync(runtime, { recursive: true })
  writeFileSync(join(runtime, 'package.json'), JSON.stringify({
    exports: { './process-control': './stub.mjs', './runner': './stub.mjs' },
  }))
  writeFileSync(join(runtime, 'stub.mjs'), `
    export class DesktopProcessObserver {
      ids = []
      register(pid) { this.ids.push(pid); return String(pid) }
      excludeIdentities(ids) { this.ids = this.ids.filter(pid => !ids.some(id => id.pid === pid)) }
      recoveryJournal() { return this.ids }
      async stopOne(id) { this.excludeIdentities([{pid: Number(id)}]) }
      async stopAll() {}
    }
  `)
  const path = join(root, 'journal.json')
  const observer = await loadProcessObserver(join(root, 'bin.js'), process.execPath, path)
  const preserve = (pid: number) => observer.preserve([{ pid, started: 'test' }])
  return { observer, path, preserve }
}

it('flushes the latest registered and preserved identities before acknowledging concurrent writes', async () => {
  const { observer, path, preserve } = await fixture()
  try {
    observer.register(1, 'one')
    observer.register(2, 'two')
    await preserve(1)
    expect(readFileSync(path, 'utf8')).toBe('[2]\n')
    await observer.stop('2')
    expect(readFileSync(path, 'utf8')).toBe('[]\n')
  } finally {
    await observer.stopAll()
  }
})

it('reuses an unchanged journal but repairs a replaced or deleted file', async () => {
  const { observer, path, preserve } = await fixture()
  try {
    await preserve(1)
    const identity = statSync(path, { bigint: true })
    await preserve(1)
    expect(statSync(path, { bigint: true }).ino).toBe(identity.ino)
    writeFileSync(path, 'invalid')
    await preserve(1)
    expect(readFileSync(path, 'utf8')).toBe('[]\n')
    rmSync(path)
    await preserve(1)
    expect(readFileSync(path, 'utf8')).toBe('[]\n')
  } finally {
    await observer.stopAll()
  }
})

it('drains active writes and prevents late notifications from recreating a clean journal', async () => {
  const { observer, path, preserve } = await fixture()
  observer.register(1, 'one')
  const pending = preserve(1)
  await observer.stopAll()
  await pending
  await preserve(1)
  expect(existsSync(path)).toBe(false)
})
