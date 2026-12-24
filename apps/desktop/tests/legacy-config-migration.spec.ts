import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { parse } from 'yaml'
import { inspectLegacyConfig, legacyConfigExternalWriterActive, migrateLegacyConfigCandidate } from '../src/legacy-config-migration.ts'

const roots: string[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))) })

async function fixture(source: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'desktop-legacy-config-'))
  roots.push(root)
  await mkdir(join(root, 'profiles/web'), { recursive: true })
  await writeFile(join(root, 'profiles/web/cordis.patch.yml'), source)
  return root
}

it.each([true, false])('backs up a known bridge flow row and preserves its explicit disabled=%s state', async (disabled) => {
  const unrelated = '# unrelated expression\n- { id: custom-provider, config: { script: !!js ctx.webRuntime.host } } # keep exactly\n'
  const source = `# bridge comment\n- { id: agents-anywhere-bridge-next, disabled: ${disabled}, config: { stateRoot: /custom/state, label: "User choice" } } # bridge tail\n${unrelated}`
  const active = await fixture(source)
  const candidate = await fixture(source)
  const plan = await inspectLegacyConfig(candidate, active)
  expect(plan.issues).toEqual([])
  expect(plan.changes).toHaveLength(1)
  expect(await migrateLegacyConfigCandidate(candidate, active, plan)).toBe(1)
  const after = await readFile(join(candidate, 'profiles/web/cordis.patch.yml'), 'utf8')
  expect(after).toMatch(new RegExp(`^- id: agents-anywhere-bridge-next\\n  disabled: ${disabled}\\n`, 'mu'))
  expect(after).toContain('# bridge comment')
  expect(after).toContain('# bridge tail')
  expect(after).toContain(unrelated)
  const options = { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }] }
  expect(parse(after, options)).toEqual(parse(source, options))
  expect(await readFile(join(active, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
  const backups = await readdir(join(active, 'diagnostics/config-backups'))
  expect(backups).toHaveLength(1)
  expect(await readFile(join(active, 'diagnostics/config-backups', backups[0]!), 'utf8')).toBe(source)
  expect((await inspectLegacyConfig(candidate, active)).changes).toEqual([])
})

it('normalizes a bridge-only flow list without changing user configuration expressions', async () => {
  const source = '# preserve\n[{ id: agents-anywhere-bridge-next, disabled: false, config: { script: !!js ctx.home } }]\n'
  const home = await fixture(source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(plan.changes).toHaveLength(1)
  const after = plan.changes[0]!.after
  expect(after).toMatch(/^- id: agents-anywhere-bridge-next\n  disabled: false\n/mu)
  expect(after).toContain('# preserve')
  expect(after).toContain('script: !!js ctx.home')
})

it('preserves a bridge alias whose anchor belongs to another unchanged row', async () => {
  const unrelated = '- id: custom-provider\n  config: &shared { stateRoot: /custom/state }\n'
  const source = `${unrelated}- { id: agents-anywhere-bridge-next, disabled: true, config: *shared }\n`
  const home = await fixture(source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(plan.changes).toHaveLength(1)
  const after = plan.changes[0]!.after
  expect(after).toContain(unrelated)
  expect(after).toMatch(/^- id: agents-anywhere-bridge-next\n  disabled: true\n  config: \*shared\n/mu)
  expect(parse(after)).toEqual(parse(source))
})

it.each(['\n', '\r\n'])('preserves merge aliases, expression tags and inline comments with %j line endings', async (newline) => {
  const unrelated = '- id: custom-provider\n  config: &paths { stateRoot: /custom/state }\n'.replaceAll('\n', newline)
  const source = `${unrelated}- { id: agents-anywhere-bridge-next, disabled: false, config: { <<: *paths, target: !!js ctx.webRuntime.host } } # keep bridge comment${newline}`
  const home = await fixture(source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(plan.changes).toHaveLength(1)
  const after = plan.changes[0]!.after
  expect(after).toContain(unrelated)
  expect(after).toContain(`- id: agents-anywhere-bridge-next${newline}  disabled: false${newline}`)
  expect(after).toContain('<<: *paths')
  expect(after).toContain('target: !!js ctx.webRuntime.host')
  expect(after).toContain(`# keep bridge comment${newline}`)
  const options = { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }] }
  expect(parse(after, options)).toEqual(parse(source, options))
})

it.each([
  '[{ id: custom, disabled: true }, { id: agents-anywhere-bridge-next, disabled: true }]\n',
  '- { id: agents-anywhere-bridge-next, disabled: !!js ctx.flag }\n',
  '- { id: agents-anywhere-bridge-next, disabled: true }\n- { id: agents-anywhere-bridge-next, disabled: false }\n',
])('leaves ambiguous or mixed whole-flow patches intact without blocking startup', async (source) => {
  const home = await fixture(source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan).toEqual({ issues: [], changes: [] })
  expect(await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
})

it('preserves both mode and every instruction field when an explicit tools choice is needed', async () => {
  const home = await fixture('- id: tools\n  config:\n    mode: both\n')
  const source = `- id: agent-instructions\n  config:\n    dshHome: ${JSON.stringify(home)}\n    maxBytes: 100\n- id: tools\n  config:\n    mode: both\n`
  await writeFile(join(home, 'profiles/web/cordis.patch.yml'), source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([{ code: 'desktop.legacy-tools-mode', file: 'profiles/web/cordis.patch.yml', row: 'tools' }])
  await expect(migrateLegacyConfigCandidate(home, home, plan)).rejects.toThrow('explicit user decision')
  expect(await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
})

it('backs up equivalent instruction rows individually without modifying other providers or private data', async () => {
  const home = await fixture('[]\n')
  const source = `# preserved comment\n- insert:\n    - id: custom-instructions\n      name: '@deepseek-ai/dsh-agent-instructions'\n      config:\n        dshHome: ${JSON.stringify(home)}\n        maxBytes: 100\n    - id: filesystem\n      config:\n        dshHome: /other-home\n`
  await writeFile(join(home, 'profiles/web/cordis.patch.yml'), source)
  await writeFile(join(home, 'credentials.yaml'), 'private credential bytes')
  await writeFile(join(home, 'session.jsonl'), 'private history bytes')
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(await migrateLegacyConfigCandidate(home, home, plan)).toBe(1)
  const after = await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')
  expect(after).toContain('# preserved comment')
  expect(after).toContain('maxBytes: 100')
  expect(after).toContain('dshHome: /other-home')
  expect(after).not.toContain(JSON.stringify(home))
  const backups = await readdir(join(home, 'diagnostics/config-backups'))
  expect(backups).toHaveLength(1)
  expect(await readFile(join(home, 'diagnostics/config-backups', backups[0]!), 'utf8')).toBe(source)
  const repeated = await inspectLegacyConfig(home, home)
  expect(await migrateLegacyConfigCandidate(home, home, repeated)).toBe(0)
  expect(await readFile(join(home, 'credentials.yaml'), 'utf8')).toBe('private credential bytes')
  expect(await readFile(join(home, 'session.jsonl'), 'utf8')).toBe('private history bytes')
})

it.each(['/other-home', 'relative-home', '!!js process.env.DSH_HOME'])('diagnoses ambiguous instruction roots without evaluating %s', async (value) => {
  const source = `- id: agent-instructions\n  config:\n    dshHome: ${value}\n`
  const home = await fixture(source)
  expect((await inspectLegacyConfig(home, home)).issues).toEqual([
    { code: 'desktop.legacy-instruction-home', file: 'profiles/web/cordis.patch.yml', row: 'agent-instructions' },
  ])
  expect(await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
})

it('refuses a plan if another writer changed configuration after inspection', async () => {
  const home = await fixture('[]\n')
  await writeFile(join(home, 'profiles/web/cordis.patch.yml'), `- id: agent-instructions\n  config:\n    dshHome: ${JSON.stringify(home)}\n`)
  const plan = await inspectLegacyConfig(home, home)
  await writeFile(join(home, 'profiles/web/cordis.patch.yml'), '# user edit\n[]\n')
  await expect(migrateLegacyConfigCandidate(home, home, plan)).rejects.toThrow('changed after inspection')
})

it.each(['diagnostics', 'diagnostics/config-backups'])('rejects a symlink at backup ancestor %s before writing outside the active home', async (relative) => {
  const home = await fixture('[]\n')
  const external = await fixture('[]\n')
  const source = `- id: agent-instructions\n  config:\n    dshHome: ${JSON.stringify(home)}\n`
  await writeFile(join(home, 'profiles/web/cordis.patch.yml'), source)
  if (relative.includes('/')) await mkdir(join(home, 'diagnostics'))
  await symlink(external, join(home, relative), 'dir')
  const before = await readdir(external)
  const plan = await inspectLegacyConfig(home, home)
  await expect(migrateLegacyConfigCandidate(home, home, plan)).rejects.toThrow('unsafe legacy configuration backup directory')
  expect(await readdir(external)).toEqual(before)
  expect(await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
})

it('migrates copied home and Profile patches while retaining the live configuration until activation', async () => {
  const active = await fixture('[]\n')
  const candidate = await fixture('[]\n')
  const homeSource = `- id: agent-instructions\n  config:\n    dshHome: ${JSON.stringify(active)}\n    maxBytes: 200\n`
  const profileSource = `- insert:\n    - id: local.instructions\n      name: '@deepseek-ai/dsh-agent-instructions'\n      config:\n        dshHome: ${JSON.stringify(active)}\n        maxBytes: 300\n`
  for (const home of [active, candidate]) {
    await writeFile(join(home, 'cordis.patch.yml'), homeSource)
    await writeFile(join(home, 'profiles/web/cordis.patch.yml'), profileSource)
  }
  const plan = await inspectLegacyConfig(candidate, active)
  expect(plan.changes).toHaveLength(2)
  expect(await migrateLegacyConfigCandidate(candidate, active, plan)).toBe(2)
  expect(await readFile(join(active, 'cordis.patch.yml'), 'utf8')).toBe(homeSource)
  expect(await readFile(join(active, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(profileSource)
  expect(await readFile(join(candidate, 'cordis.patch.yml'), 'utf8')).not.toContain('dshHome:')
  expect(await readFile(join(candidate, 'profiles/web/cordis.patch.yml'), 'utf8')).not.toContain('dshHome:')
  expect(await readdir(join(active, 'diagnostics/config-backups'))).toHaveLength(2)
  expect((await inspectLegacyConfig(candidate, active)).changes).toEqual([])
})

it('diagnoses an environment both override even when no patch selects it', async () => {
  const home = await fixture('[]\n')
  expect((await inspectLegacyConfig(home, home, 'both')).issues).toEqual([
    { code: 'desktop.legacy-tools-mode', file: 'DSH_TOOLS_MODE', row: 'tools' },
  ])
})

it('keeps a shared home patch intact while another Profile holds a writer lease', async () => {
  const home = await fixture('[]\n')
  const source = `- id: agent-instructions\n  config:\n    dshHome: ${JSON.stringify(home)}\n`
  await writeFile(join(home, 'cordis.patch.yml'), source)
  const plan = await inspectLegacyConfig(home, home)
  await mkdir(join(home, 'plugin-snapshots/v1'), { recursive: true })
  await writeFile(join(home, 'plugin-snapshots/v1/.profile-plugin-mutation.headless.lock'), JSON.stringify({ pid: process.pid }))
  expect(await legacyConfigExternalWriterActive(home)).toBe(true)
  await expect(migrateLegacyConfigCandidate(home, home, plan)).rejects.toThrow('another Profile writer')
  expect(await readFile(join(home, 'cordis.patch.yml'), 'utf8')).toBe(source)
})

it('keeps explicit title, timeline and paid translation settings through the auxiliary model migration', async () => {
  const home = await fixture(`
- id: session-title-llm
  config: { provider: local, model: custom, targetWords: 4 }
- id: timeline-experimental
  config: { reportReasoningEffort: low }
- id: translator
  config: { provider: deepseek-account, deepseekTimeoutMs: 10000, deepseekMaxOutputTokens: 128 }
- id: cot-translation
  config: { provider: deepseek-account }
`)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(parse(plan.changes[0]!.after)).toEqual([
    { id: 'session-title-llm', config: { targetWords: 4 } },
    { id: 'timeline-experimental', config: {} },
    { id: 'translator', config: { provider: 'llm', llmTimeoutMs: 10000, llmMaxOutputTokens: 128 } },
    { id: 'cot-translation', config: { provider: 'llm' } },
    { id: 'auxiliary-model-session-title', config: { model: { provider: 'local', model: 'custom' } } },
    { id: 'auxiliary-model-timeline-report', config: { model: 'primary', reasoningEffort: 'low' } },
    { id: 'auxiliary-model-translation', config: { model: { provider: 'deepseek-account', model: 'deepseek-flash' }, reasoningEffort: 'off' } },
  ])
  await migrateLegacyConfigCandidate(home, home, plan)
  expect(await inspectLegacyConfig(home, home)).toEqual({ changes: [], issues: [] })
})

it.each([
  '- id: session-title-llm\n  config: { provider: !!js ctx.provider, model: local }',
  '- id: translator\n  config: { provider: deepseek-account }\n- id: cot-translation\n  config: { provider: deepseek-official }',
  '- id: translator\n  config: { provider: deepseek-account }\n- id: auxiliary-model-translation\n  config: { model: primary }',
])('never guesses conflicting or dynamic model routes (%s)', async (source) => {
  const home = await fixture(source)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues[0]?.code).toBe('desktop.legacy-config-invalid')
  await expect(migrateLegacyConfigCandidate(home, home, plan)).rejects.toThrow('explicit user decision')
  expect(await readFile(join(home, 'profiles/web/cordis.patch.yml'), 'utf8')).toBe(source)
})

it('retires only shipped workflow wrappers while preserving preset tool settings', async () => {
  const home = await fixture(`
- id: preset-standard
  config:
    plugins:
      - id: delegation
        name: cordis:group
        group: true
        isolate: { workflowEngine: true }
        config:
          - { id: tool-subagent-control, name: '@deepseek-ai/dsh-tool-subagent-control', config: { interrupt: false } }
          - { id: tool-subagent, name: '@deepseek-ai/dsh-tool-subagent' }
          - { id: tool-subagent-fork, name: '@deepseek-ai/dsh-tool-subagent' }
          - { id: workflow-ptc, name: '@deepseek-ai/dsh-workflow-ptc' }
          - { id: tool-workflow, name: '@deepseek-ai/dsh-tool-workflow' }
      - { id: my-tools, name: '@deepseek-ai/dsh-agent-tool-presentation', config: { mode: ptc } }
`)
  const plan = await inspectLegacyConfig(home, home)
  expect(plan.issues).toEqual([])
  expect(parse(plan.changes[0]!.after)).toEqual([{ id: 'preset-standard', config: { plugins: [
    { id: 'tool-subagent-control', name: '@deepseek-ai/dsh-tool-subagent-control', config: { interrupt: false } },
    { id: 'tool-subagent', name: '@deepseek-ai/dsh-tool-subagent' },
    { id: 'tool-subagent-fork', name: '@deepseek-ai/dsh-tool-subagent' },
    { id: 'my-tools', name: '@deepseek-ai/dsh-tool-registry-ptc' },
  ] } }])
})
