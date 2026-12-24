/** Community builds retain verified artifacts. Mirroring is a separate, opt-in workflow. */
import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { expect, it } from 'vitest'

function workflow(name: string) {
  return load(readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8')) as {
    on: Record<string, unknown>
    permissions: Record<string, string>
    jobs: Record<string, {
      if?: string
      permissions?: Record<string, string>
      needs?: string[]
      steps: Array<{ uses?: string; run?: string; with?: Record<string, unknown> }>
    }>
  }
}

it('keeps desktop packaging manual and unable to publish a GitHub Release', () => {
  const build = workflow('desktop-packages')
  expect(Object.keys(build.on)).toEqual(['workflow_dispatch'])
  expect(build.permissions).toEqual({ contents: 'read', actions: 'read' })
  for (const job of Object.values(build.jobs)) expect(job.permissions).toBeUndefined()
  for (const platform of ['macos', 'windows', 'linux']) {
    const commands = build.jobs[platform]!.steps.filter(step => step.run?.includes('electron-builder/out/cli/cli.js'))
    expect(commands).toHaveLength(1)
    expect(commands[0]!.run).toContain('--publish never')
  }
  const checksums = build.jobs.checksums!
  expect(checksums.needs).toEqual(['macos', 'windows-smoke', 'linux'])
  expect(checksums.steps.find(step => step.uses?.startsWith('actions/download-artifact@'))?.with)
    .toMatchObject({ pattern: 'desktop-*', 'merge-multiple': true })
  expect(checksums.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'))?.with)
    .toMatchObject({ name: 'desktop-checksums', path: 'dist/SHA256SUMS', 'if-no-files-found': 'error' })
})

it('syncs published GitHub releases separately through the verified CNB mirror', () => {
  const mirror = workflow('sync-cnb-desktop-releases')
  expect(mirror.permissions).toEqual({ contents: 'read' })
  expect(mirror.on.release).toEqual({ types: ['published', 'edited', 'unpublished', 'deleted'] })
  expect(mirror.on).not.toHaveProperty('workflow_run')
  const sync = mirror.jobs.sync!
  expect(sync.if).toContain("vars.CNB_SYNC_ENABLED == 'true'")
  const verify = sync.steps.findIndex(step => step.run?.includes('node scripts/sync-cnb-desktop-releases.mjs'))
  expect(verify).toBeGreaterThanOrEqual(0)
  expect(sync.steps.findIndex(step => step.run?.includes('git push'))).toBeGreaterThan(verify)
})
