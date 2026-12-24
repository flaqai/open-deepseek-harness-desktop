/** Desktop-owned repair capabilities. No renderer-supplied paths, commands or model output. */
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { lstat, mkdir, readFile, rm, writeFile, mkdtemp } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const actions = ['inspect', 'verify', 'backup', 'repair', 'rollback'] as const
export type RepairAction = typeof actions[number]

/** Grant a single local diagnostic Host the fixed set of recovery actions. */
export async function openRepairBridge(run: (action: RepairAction) => Promise<string>) {
  const token = randomUUID()
  let busy = false
  let closed = false
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    const send = (code: number, message: string): void => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' })
      res.end(JSON.stringify({ message }))
    }
    if (req.method !== 'POST' || req.url !== '/repair' || req.headers.origin !== undefined
      || req.headers.authorization !== `Bearer ${token}` || closed) { send(403, 'Unavailable'); return }
    if (busy) { send(409, 'Repair in progress'); return }
    let body = ''
    req.setEncoding('utf8')
    req.on('error', () => res.destroy())
    req.on('data', (part: string) => {
      body += part
      if (body.length > 256) req.destroy()
    })
    req.on('end', () => {
      if (busy || closed) { send(409, 'Unavailable'); return }
      let action: RepairAction
      try {
        const payload = JSON.parse(body) as { action: RepairAction }
        if (!actions.includes(payload.action) || Object.keys(payload).length !== 1) { send(400, 'Unsupported request'); return }
        action = payload.action
      } catch { send(400, 'Invalid request'); return }
      busy = true
      void run(action).then((result) => { send(200, result) }, () => { send(500, 'Operation failed. Check Desktop diagnostics.') })
        .finally(() => { busy = false })
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  server.unref()
  const address = server.address()
  if (!address || typeof address === 'string') { server.close(); throw new Error('Repair bridge unavailable') }
  return {
    environment: { DSH_DESKTOP_REPAIR_URL: `http://127.0.0.1:${address.port}/repair`, DSH_DESKTOP_REPAIR_TOKEN: token },
    get busy() { return busy },
    close() { closed = true; server.close(); server.closeAllConnections() },
  }
}

/** Back up fixed configuration files locally, never include it in an exported report. */
export async function backupRepairSettings(home: string): Promise<string> {
  const folder = await mkdtemp(join(home, 'settings-backup-'))
  let count = 0
  try {
    for (const relative of ['settings.yaml', 'cordis.patch.yml', 'profiles/web/cordis.patch.yml', 'profiles/web/package.json']) {
      const source = join(home, relative)
      const target = join(folder, relative)
      const info = await lstat(source).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
        throw error
      })
      if (!info) continue
      if (!info.isFile() || info.size > 4_194_304) throw new Error('Cannot back up settings')
      if (relative.startsWith('profiles/')) {
        for (const part of ['profiles', 'profiles/web']) {
          if (!(await lstat(join(home, part))).isDirectory()) throw new Error('Unsupported Profile path')
        }
      }
      await mkdir(dirname(target), { recursive: true, mode: 0o700 })
      const original = await readFile(source)
      await writeFile(target, original, { flag: 'wx', mode: 0o600 })
      if (!original.equals(await readFile(target))) throw new Error('Backup verification failed')
      count++
    }
    if (!count) await rm(folder, { recursive: true })
    return count ? 'Local configuration backup verified. No configuration changed.' : 'No configuration files to back up.'
  } catch (error) {
    await rm(folder, { recursive: true, force: true })
    throw error
  }
}

export interface RepairSession {
  incidentId: string
  sessionId?: string
  accepted?: boolean
}

/** Persist only opaque request and Session IDs across a lost first-turn acknowledgement. */
export class RepairReceipt {
  readonly #path: string
  #current: RepairSession = { incidentId: randomUUID() }
  #writes: Promise<void> = Promise.resolve()
  constructor(directory: string, home: string) {
    this.#path = join(directory, 'repair-' + createHash('sha256').update(home).digest('hex') + '.json')
  }
  async begin(key: string, isolated: boolean): Promise<RepairSession> {
    await this.#writes
    const fingerprint = createHash('sha256').update(key).digest('hex')
    if (!isolated) {
      try {
        const saved = JSON.parse(await readFile(this.#path, 'utf8')) as RepairSession & { fingerprint: string }
        if (saved.fingerprint === fingerprint && typeof saved.incidentId === 'string'
          && /^[a-f0-9-]{36}$/u.test(saved.incidentId) && (saved.sessionId === undefined || validId(saved.sessionId))) {
          this.#current = {
            incidentId: saved.incidentId, ...(saved.sessionId ? { sessionId: saved.sessionId } : {}), accepted: saved.accepted === true,
          }
          return this.#current
        }
      } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    }
    this.#current = { incidentId: randomUUID() }
    if (!isolated) await writeFileAtomic(this.#path, JSON.stringify({ fingerprint, ...this.#current }), { mode: 0o600 })
    return this.#current
  }
  record(id: unknown, session: unknown, accepted: unknown, isolated: boolean): Promise<void> {
    const write = this.#writes.then(async () => {
      if (id !== this.#current.incidentId || !validId(session) || typeof accepted !== 'boolean'
        || (this.#current.sessionId !== undefined && session !== this.#current.sessionId)) throw new Error('Invalid repair session')
      if (this.#current.accepted) return
      if (!isolated) {
        const previous = JSON.parse(await readFile(this.#path, 'utf8')) as { fingerprint: string; incidentId: string }
        if (previous.incidentId !== id) throw new Error('Stale repair session')
        const record = { fingerprint: previous.fingerprint, incidentId: id, sessionId: session, accepted }
        await writeFileAtomic(this.#path, JSON.stringify(record), { mode: 0o600 })
      }
      Object.assign(this.#current, { sessionId: session, accepted })
    })
    this.#writes = write.catch(() => {})
    return write
  }
  async clear(): Promise<void> {
    await this.#writes
    await rm(this.#path, { force: true })
  }
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/u.test(value)
}
