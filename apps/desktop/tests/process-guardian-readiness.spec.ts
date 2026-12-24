import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { loadProcessObserver } from '../src/process-observer.ts'

const spawn = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof import('node:child_process')>(), spawn,
}))

class FakeChild extends EventEmitter {
  pid = 101
  exitCode = null
  signalCode = null
  unref = vi.fn()
  kill = vi.fn()
  send = vi.fn()
}

async function start() {
  const home = mkdtempSync(join(tmpdir(), 'dsh-guardian-admission-'))
  onTestFinished(() => { rmSync(home, { recursive: true, force: true }) })
  const runtime = join(home, 'node_modules', '@deepseek-ai', 'dsh-subprocess-local')
  mkdirSync(runtime, { recursive: true })
  writeFileSync(join(runtime, 'package.json'), JSON.stringify({
    exports: { './process-control': './stub.mjs', './runner': './stub.mjs' },
  }))
  writeFileSync(join(runtime, 'stub.mjs'), 'export class DesktopProcessObserver { async stopAll() {} }')
  const first = new FakeChild()
  const second = new FakeChild()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  spawn.mockReturnValueOnce(first).mockReturnValueOnce(second)
  const result = loadProcessObserver(join(home, 'bin.js'), process.execPath, join(home, 'journal'), join(home, 'persistent'))
  await vi.waitFor(() => { expect(spawn).toHaveBeenCalledTimes(1) })
  return { first, second, result }
}

afterEach(() => {
  vi.useRealTimers()
  spawn.mockReset()
  vi.restoreAllMocks()
})

it('discards late readiness and retries only after the first guardian actually exits', async () => {
  const { first, second, result } = await start()
  await vi.advanceTimersByTimeAsync(5_000)
  expect(first.send).toHaveBeenCalledWith({ type: 'clean' }, expect.any(Function))
  expect(first.listenerCount('message')).toBe(0)
  first.emit('message', { type: 'ready' })
  expect(spawn).toHaveBeenCalledTimes(1)
  first.emit('exit', 0)
  await vi.advanceTimersByTimeAsync(1)
  expect(spawn).toHaveBeenCalledTimes(2)
  second.emit('message', { type: 'ready' })
  const observer = await result
  second.send.mockImplementation(() => second.emit('exit', 0))
  await observer.stopAll()
  expect(second.listenerCount('exit')).toBe(0)
})

it('does not admit a second process if exit is not confirmed even after escalation', async () => {
  const { first, result } = await start()
  const check = expect(result).rejects.toMatchObject({ code: 'desktop.process-guardian-busy' })
  await vi.advanceTimersByTimeAsync(10_000)
  await check
  expect(first.kill).toHaveBeenCalledWith('SIGKILL')
  expect(spawn).toHaveBeenCalledTimes(1)
})

it('gives up after two readiness timeouts without treating the journal as corrupt', async () => {
  const { first, second, result } = await start()
  first.send.mockImplementation(() => first.emit('exit', 0))
  second.send.mockImplementation(() => second.emit('exit', 0))
  const check = expect(result).rejects.toMatchObject({ code: 'desktop.process-guardian-timeout' })
  await vi.advanceTimersByTimeAsync(11_000)
  await check
  expect(spawn).toHaveBeenCalledTimes(2)
})
