import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { recordPluginUpdateReminder, rememberPreviousDesktopVersion } from '../src/plugin-update-reminder.ts'

describe('packaged desktop plugin update reminder', () => {
  let root: string
  let receipt: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-plugin-update-reminder-'))
    receipt = join(root, '.desktop-ready-version')
  })
  afterEach(async () => rm(root, { recursive: true, force: true }))

  it('records a first launch without prompting and prompts once after an upgrade', async () => {
    expect(await recordPluginUpdateReminder(receipt, '0.2.3-alpha.4')).toBe(false)
    expect(await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')).toBe(true)
    expect(await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')).toBe(false)
    expect(await readFile(receipt, 'utf8')).toBe('0.3.0-rc.2\n')
  })

  it('recognizes an upgrade from the previous bundled preset marker', async () => {
    await rememberPreviousDesktopVersion(receipt, '0.2.3-alpha.4')
    // An interrupted first launch can leave the preset marker on the new version.
    await rememberPreviousDesktopVersion(receipt, '0.3.0-rc.2')
    expect(await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')).toBe(true)
    expect(await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')).toBe(false)
  })

  it('preserves the latest ready version when an older package is opened', async () => {
    await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')
    expect(await recordPluginUpdateReminder(receipt, '0.2.3-alpha.4')).toBe(false)
    expect(await recordPluginUpdateReminder(receipt, '0.3.0-rc.2')).toBe(false)
  })
})
