import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { invalidCredentialToken, moveRejectedCredentials } from '../src/credential-recovery.ts'

it('only moves the rejected version after confirmation and retains all bytes', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-rejected-'))
  try {
    const path = join(home, '.credentials.yaml')
    expect(await invalidCredentialToken(home)).toBeUndefined()
    await writeFile(path, 'invalid: [')
    const token = await invalidCredentialToken(home)
    if (!token) throw new Error('Expected rejected document')
    await writeFile(path, 'changed: [')
    expect(await moveRejectedCredentials(home, token)).toBe(false)
    expect(await readFile(path, 'utf8')).toBe('changed: [')
    await writeFile(path, 'invalid: [')
    expect(await moveRejectedCredentials(home, token)).toBe(true)
    const files = await readdir(home)
    expect(files).toHaveLength(1)
    expect(files[0]).toMatch(/^\.credentials\.yaml\.bak-/u)
    expect(await readFile(join(home, files[0] ?? ''), 'utf8')).toBe('invalid: [')
  } finally { await rm(home, { recursive: true, force: true }) }
})
