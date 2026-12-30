import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { describe, expect, it } from 'vitest'

describe('Web bundle composition', () => {
  it('ships a patch file accepted by the runtime overlay parser', () => {
    const patchPath = fileURLToPath(new URL('../cordis.patch.yml', import.meta.url))
    expect(() => loadOverlayPatches('web-bundle-test', patchPath)).not.toThrow()
  })

  it('limits background indexing and keeps model-side history tools out of the default Web profile', () => {
    const patches = loadOverlayPatches('web-bundle-test', fileURLToPath(new URL('../cordis.patch.yml', import.meta.url)))
    expect(patches.find(row => row.id === 'session-search-sqlite')?.config).toMatchObject({
      warmup: true, buildSessions: 1, buildSliceMs: 12, backgroundPauseMs: 60, backgroundMinMemoryBytes: 134217728,
    })
    expect(patches.flatMap(row => row.insert ?? []).map(row => row.name)).not.toContain('@deepseek-ai/dsh-tool-session-query')
  })

  it('exposes the Web carrier to Connection for dedicated plugin RPC routes', async () => {
    const patch = await readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
    expect(patch).toMatch(
      /- id: connection[\s\S]*?name: '@deepseek-ai\/dsh-client-connection'[\s\S]*?inject: \[webStartup, webServer\]/,
    )
  })
})
