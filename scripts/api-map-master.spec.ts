import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('keeps upstream-only publishing workflows out of the community repository', () => {
  for (const name of ['api-map-master', 'npm-dist-tag', 'desktop-publish', 'desktop-rollout']) {
    expect(existsSync(resolve(import.meta.dirname, `../.github/workflows/${name}.yml`)), name).toBe(false)
  }
})
