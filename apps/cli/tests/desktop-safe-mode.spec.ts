/** Safe-mode configuration must remain separate from the user's editable Profile. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { composeEntries } from '@deepseek-ai/dsh-app-boot'
import { INSTALL_ANCHOR } from '../src/install-anchor.ts'
import { prepareDesktopSafeProfile, safeModeOverlays, takeDesktopSafeLaunch } from '../src/desktop-safe-mode.ts'

const homes: string[] = []
afterEach(() => {
  for (const path of homes.splice(0)) rmSync(path, { recursive: true, force: true })
})

function fixture(source: string) {
  const home = mkdtempSync(join(tmpdir(), 'desktop-safe-profile-'))
  homes.push(home)
  const root = join(home, 'isolated')
  const dir = join(home, 'profiles', 'web')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'cordis.patch.yml')
  writeFileSync(file, source)
  return { home, root, file }
}

it('removes private channel details before creating a launch snapshot and restricts the bridge to diagnostic Web', () => {
  const env = {
    DSH_DESKTOP_REPAIR_URL: 'http://127.0.0.1:3011/repair', DSH_DESKTOP_REPAIR_TOKEN: 'fixture',
    DSH_PROFILE_DIAGNOSTIC_MODE: '1', DSH_PROFILE_SAFE_MODE: 'isolated',
  }
  expect(takeDesktopSafeLaunch('headless', { ...env })).toBeUndefined()
  expect(takeDesktopSafeLaunch('web', { ...env, DSH_PROFILE_DIAGNOSTIC_MODE: '0' })).toBeUndefined()
  expect(() => takeDesktopSafeLaunch('web', { ...env, DSH_DESKTOP_REPAIR_URL: 'http://example.invalid' })).toThrow('invalid')
  expect(takeDesktopSafeLaunch('web', env)).toEqual({
    isolated: true, bridge: { url: 'http://127.0.0.1:3011/repair', token: 'fixture' },
  })
  expect(env).toEqual({ DSH_PROFILE_DIAGNOSTIC_MODE: '1' })
})

it.each([true, false])('applies only model preferences to private configuration (isolated=%s)', (isolated) => {
  const source = [
    '- id: agent-default-model',
    '  config: {provider: custom, model: test}',
    '- insert: [{id: user-plugin, name: dsh-example}]',
    '- id: llm-pi-ai',
    '  config: {providers: {bad: {__jsExpr: unsafe}}}',
    '- id: llm-deepseek',
    '  config: {apiKey: embedded}',
    '- id: auxiliary-model-session-title',
    '  config: {model: {provider: other, model: paid}}',
    '- id: product-analytics',
    '  config: {enabled: true}',
    '- id: session-log-deepseek',
    '  config: {enabled: true}',
    '- id: schedule',
    '  disabled: false',
  ].join('\n')
  const { home, root, file } = fixture(source)
  const profile = prepareDesktopSafeProfile(root, home, INSTALL_ANCHOR, isolated)
  expect(profile.patchPath).not.toBe(file)
  expect(profile.patches).toEqual([{ id: 'agent-default-model', config: { provider: 'custom', model: 'test' } }])
  const entries = composeEntries([profile.layers.flatMap(layer => layer.patches), profile.patches, safeModeOverlays(isolated)])
  const active = entries.filter(row => !row.disabled).map(row => row.id)
  expect(active).toContain('preset-desktop-repair')
  const repair = entries.find(row => row.id === 'preset-desktop-repair')
  expect(repair?.config).toMatchObject({
    plugins: [
      { id: 'persona' },
      { id: 'tool-registry-native', config: { allow: ['desktop_recovery'] } },
    ],
  })
  expect(active.includes('preset-standard')).toBe(!isolated)
  for (const id of ['user-plugin', 'schedule', 'ui-schedule', 'remote-connection', 'cua-runtime']) expect(active).not.toContain(id)
  for (const id of ['product-analytics', 'desktop-product-telemetry', 'session-log-deepseek', 'session-telemetry-otel']) {
    expect(active).not.toContain(id)
  }
  for (const slot of ['session-title', 'timeline-report', 'translation', 'auto-review']) {
    expect(entries.find(row => row.id === `auxiliary-model-${slot}`)?.config).toMatchObject({ model: 'primary' })
  }
  rmSync(root, { recursive: true })
  expect(readFileSync(file, 'utf8')).toBe(source)
})

it.each(['- id: storage-json\n  config: {root: other}', '- insert: [{id: session-persistence-sqlite}]', '{broken'])(
  'refuses shared writes when configuration is ambiguous but still admits isolated repair (%s)', (source) => {
    const { home, root } = fixture(source)
    expect(() => prepareDesktopSafeProfile(root, home, INSTALL_ANCHOR, false)).toThrow('desktop.safe-storage-unsupported')
    expect(prepareDesktopSafeProfile(root, home, INSTALL_ANCHOR, true).patches).toEqual([])
  },
)
