import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hasManagedWorkspacePtcBlock } from '../src/workspace-ptc-plugin.ts'

it('detects the retired managed Python PTC row while ignoring a user-managed adapter', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-retired-ptc-'))
  const profile = join(home, 'profiles', 'web')
  try {
    expect(await hasManagedWorkspacePtcBlock(home)).toBe(false)
    await mkdir(profile, { recursive: true })
    const patch = join(profile, 'cordis.patch.yml')
    const custom = '- insert:\n  - name: custom-ptc\n'
    await writeFile(patch, custom)
    expect(await hasManagedWorkspacePtcBlock(home)).toBe(false)
    await writeFile(patch, `${custom}# BEGIN community-desktop:workspace-runtime:ptc\n- insert: []\n# END community-desktop:workspace-runtime:ptc\n`)
    expect(await hasManagedWorkspacePtcBlock(home)).toBe(true)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})
