import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compatibleOnlineUpdate, readStartupOnlinePlugins } from '../src/startup-online-plugin-updates.ts'

describe('startup online plugin updates', () => {
  it('retains user-owned online bindings while excluding local and disabled installs from offers', async () => {
    const home = await mkdtemp(join(tmpdir(), 'dsh-online-plugin-'))
    const profile = join(home, 'profiles', 'web')
    const dependencies = {
      dshmarket: '^1.73.10',
      'disabled-plugin': '1.0.0',
      'git-plugin': 'github:owner/plugin#v1.0.0',
      'local-plugin': 'file:../local.tgz',
    }
    try {
      for (const name of Object.keys(dependencies)) {
        const path = join(profile, 'node_modules', name)
        await mkdir(path, { recursive: true })
        await writeFile(join(path, 'package.json'), JSON.stringify({ name, version: '1.0.0' }))
      }
      await writeFile(join(profile, 'package.json'), JSON.stringify({
        dependencies, dsh: { profile: { bundles: ['dshmarket', 'git-plugin', 'local-plugin'] } },
      }))
      const result = await readStartupOnlinePlugins(home)
      expect([...result.bindings]).toEqual(['dshmarket', 'disabled-plugin', 'git-plugin'])
      expect(result.candidates).toEqual([{ packageName: 'dshmarket', version: '1.0.0' }])
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })

  it('offers only newer stable updates with the same identity and compatible Harness requirements', () => {
    const installed = { packageName: 'dshmarket', version: '1.73.10' }
    const candidate = { name: 'dshmarket', version: '1.88.2', dsh: { bundle: { patch: './bundle.yml' } } }
    const check = (metadata: Parameters<typeof compatibleOnlineUpdate>[1]) => (
      compatibleOnlineUpdate(installed, metadata, '0.3.0-rc.2', 'darwin')
    )
    expect(check({
      ...candidate, peerDependencies: { '@deepseek-ai/dsh-settings': '^0.3.0-alpha.1' },
    })).toEqual({ packageName: 'dshmarket', version: '1.88.2' })
    expect(check({
      ...candidate, peerDependencies: { '@deepseek-ai/dsh-settings': '^0.2.3-alpha.1' },
    })).toBeUndefined()
    expect(check({ ...candidate, version: '1.88.3-beta.1' })).toBeUndefined()
    expect(check({ ...candidate, version: installed.version })).toBeUndefined()
    expect(check({ ...candidate, name: 'other-plugin' })).toBeUndefined()
    expect(check({ ...candidate, dsh: { bundle: { patch: './bundle.yml', platforms: ['win32'] } } })).toBeUndefined()
  })
})
