/** Remember the last desktop version evaluated for startup plugin updates. */

import { readFile, writeFile } from 'node:fs/promises'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { gt, valid } from 'semver'

/** Preserve the previous release before startup updates its bundled preset marker. */
export async function rememberPreviousDesktopVersion(path: string, version: string | undefined): Promise<void> {
  if (version === undefined || valid(version) === null) return
  try {
    await writeFile(path, `${version}\n`, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
}

/** Record this startup and report whether it follows a packaged desktop upgrade. */
export async function recordPluginUpdateReminder(
  path: string, version: string,
): Promise<boolean> {
  if (valid(version) === null) return false
  let previousVersion: string | null = null
  try {
    previousVersion = valid((await readFile(path, 'utf8')).trim())
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (previousVersion !== null && !gt(version, previousVersion)) return false
  await writeFileAtomic(path, `${version}\n`, { mode: 0o600, dirMode: 0o700 })
  return previousVersion !== null
}
