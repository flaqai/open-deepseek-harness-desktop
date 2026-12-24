/** Linux uses the community package workflow rather than the upstream publishing service. */
import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { expect, it } from 'vitest'

const workflow = load(readFileSync(new URL('../.github/workflows/desktop-packages.yml', import.meta.url), 'utf8')) as {
  on: { workflow_dispatch: { inputs: { target: { options: string[] } } } }
  jobs: Record<string, {
    if: string
    needs: string | string[]
    'runs-on': string
    steps: Array<{ uses?: string; run?: string; with?: Record<string, string> }>
  }>
}
const linux = workflow.jobs.linux!

it('uses the native Linux runner and the same immutable plugin snapshot as the other targets', () => {
  expect(workflow.on.workflow_dispatch.inputs.target.options).toContain('linux-x64')
  expect(linux.if).toContain("inputs.target == 'linux-x64'")
  expect(linux.if).toContain("inputs.windows_candidate_run_id == ''")
  expect(linux.needs).toBe('bundled-plugins')
  expect(linux['runs-on']).toBe('ubuntu-24.04')
  expect(linux.steps.find(step => step.uses?.startsWith('actions/checkout@'))?.with).toMatchObject({ 'persist-credentials': false })
  expect(linux.steps.find(step => step.uses?.startsWith('actions/setup-node@'))?.with).toMatchObject({ cache: 'pnpm' })
  expect(linux.steps.find(step => step.uses?.startsWith('actions/download-artifact@'))?.with)
    .toEqual({ name: 'bundled-plugin-snapshot', path: 'apps/desktop/bundled-plugins' })
})

it('checks Linux resources before retaining DEB and RPM artifacts for checksums', () => {
  let previous = -1
  for (const command of [
    'pnpm install --frozen-lockfile',
    'verify:desktop:bundled-plugin-snapshot',
    'build:community-desktop',
    'prepare-workspace-runtime.ts linux-x64',
    'prepare-unix-runtime.mjs --target linux-x64',
    '--linux deb rpm --x64 --publish never',
    'desktop-smoke.mjs package linux-x64',
  ]) {
    const index = linux.steps.findIndex(step => step.run?.includes(command))
    expect(index, command).toBeGreaterThan(previous)
    previous = index
  }
  const upload = linux.steps.findIndex(step => step.uses?.startsWith('actions/upload-artifact@'))
  expect(upload).toBeGreaterThan(previous)
  expect(linux.steps[upload]?.with).toMatchObject({ name: 'desktop-linux-x64', 'if-no-files-found': 'error' })
  expect(linux.steps[upload]?.with?.path?.trim().split('\n')).toEqual(
    ['deb', 'rpm'].map(extension => `.artifacts/desktop-linux/DeepSeek-Harness-linux-x64.${extension}`),
  )
  expect(workflow.jobs.checksums!.needs).toContain('linux')
  expect(workflow.jobs.checksums!.if).toContain("inputs.target == 'linux-x64' && needs.linux.result == 'success'")
})
