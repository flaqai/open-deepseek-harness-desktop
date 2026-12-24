import { createHash } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CREDENTIALS_FILENAME, parseCredentialsDocument } from '@deepseek-ai/dsh-credentials-local'
import { credentialsDocumentFailureOf, resetCredentialsDocument } from '@deepseek-ai/dsh-credentials-local/document-recovery'

/** Return only a private change token for a rejected local document. Never send it to the renderer. */
export async function invalidCredentialToken(home: string): Promise<string | undefined> {
  const path = join(home, CREDENTIALS_FILENAME)
  const file = await lstat(path).catch((error: unknown) => {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error
    return undefined
  })
  if (!file?.isFile()) return undefined
  const bytes = await readFile(path)
  try {
    parseCredentialsDocument(bytes.toString('utf8'), path)
    return undefined
  } catch (error) {
    if (!credentialsDocumentFailureOf(error)) throw error
    return createHash('sha256').update(bytes).digest('hex')
  }
}

/** Check again under the provider lock so a corrected file is never moved after confirmation. */
export async function moveRejectedCredentials(home: string, expected: string): Promise<boolean> {
  return !!await resetCredentialsDocument(join(home, CREDENTIALS_FILENAME),
    async () => await invalidCredentialToken(home) === expected)
}
