import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Detect a legacy Desktop-managed Python PTC patch before its removal. */
export async function hasManagedWorkspacePtcBlock(home: string): Promise<boolean> {
  try {
    const patch = await readFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), 'utf8')
    return patch.includes('# BEGIN community-desktop:workspace-runtime:ptc')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}
