/** Inspect legacy configuration fields and bridge toggle formatting before Desktop starts. */
import { createHash } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { Document, isMap, isScalar, isSeq, parseDocument } from 'yaml'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { inspectProfileMutationLock } from './menu-mutation-guard.ts'
import { AGENTS_ANYWHERE_ROW } from './agents-anywhere-profile.ts'

const PATCHES = ['cordis.patch.yml', 'profiles/web/cordis.patch.yml'] as const

export interface LegacyConfigIssue {
  readonly code: 'desktop.legacy-tools-mode' | 'desktop.legacy-instruction-home' | 'desktop.legacy-config-invalid'
  readonly file: string
  readonly row: string
}

export interface LegacyConfigPlan {
  readonly issues: readonly LegacyConfigIssue[]
  readonly changes: readonly { readonly file: string; readonly before: string; readonly after: string }[]
}

function explicitHome(value: string): string | undefined {
  const expanded = value === '~' ? homedir()
    : value.startsWith('~/') || value.startsWith('~\\') ? join(homedir(), value.slice(2)) : value
  return isAbsolute(expanded) ? resolve(expanded) : undefined
}

/** Convert only the bridge's literal toggle row; unrelated source bytes stay intact. */
function blockBridgePatch(source: string): string {
  const document = parseDocument(source, {
    customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }],
  })
  if (document.errors.length > 0 || !isSeq(document.contents)) return source
  const rows = document.contents.items.filter((item) => {
    if (!isMap(item)) return false
    const id: unknown = item.get('id', true)
    return isScalar(id) && id.tag === undefined && id.value === AGENTS_ANYWHERE_ROW
  })
  const row = rows[0]
  if (rows.length !== 1 || !isMap(row)) return source
  const id = row.items[0]?.key
  const disabled = row.items[1]?.key
  const value: unknown = row.get('disabled', true)
  if (!isScalar(id) || id.value !== 'id' || !isScalar(disabled) || disabled.value !== 'disabled'
    || !isScalar(value) || value.tag !== undefined || typeof value.value !== 'boolean') return source
  if (document.contents.flow) {
    // A mixed flow list cannot contain one block entry without rewriting the
    // other rows. Preserve that user-authored representation for manual review.
    if (document.contents.items.length !== 1) return source
    document.contents.flow = false
    row.flow = false
    return String(document)
  }
  if (!row.flow) return source
  const [start, end] = row.range
  if (!/(?:^|\n)- $/u.test(source.slice(0, start))) return source
  const normalized = row.clone()
  normalized.flow = false
  // Container comments fall outside range[0..1] and remain in the source;
  // pair/scalar comments inside the row are serialized with their owners.
  normalized.commentBefore = null
  normalized.comment = null
  const block = new Document(normalized, document.options).toString({ verifyAliasOrder: false }).replace(/\n$/u, '')
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  return source.slice(0, start) + block.split('\n').join(`${newline}  `) + source.slice(end)
}

// Only rewrite the shipped delegation wrapper. A user's custom group can
// contain unrelated scopes, so never flatten it on the strength of its id.
function migratePresetPlugins(plugins: unknown): boolean {
  if (!isSeq(plugins)) return false
  let changed = false
  for (const [index, plugin] of plugins.items.entries()) {
    if (!isMap(plugin)) continue
    const config = plugin.get('config', true)
    if (plugin.get('name') === '@deepseek-ai/dsh-agent-tool-presentation' && isMap(config)
      && config.items.length === 1 && !config.anchor) {
      const mode = config.get('mode', true)
      if (isScalar(mode) && !mode.tag && (mode.value === 'native' || mode.value === 'ptc')) {
        plugin.set('name', `@deepseek-ai/dsh-tool-registry-${mode.value}`)
        plugin.delete('config')
        changed = true
      }
    }
    if (plugin.get('id') !== 'delegation' || plugin.get('name') !== 'cordis:group'
      || plugin.get('group') !== true || plugin.items.length !== 5 || plugin.anchor
      || !isSeq(config) || config.anchor) continue
    const isolate = plugin.get('isolate', true)
    if (!isMap(isolate) || isolate.items.length !== 1 || isolate.get('workflowEngine') !== true) continue
    const names = ['tool-subagent-control', 'tool-subagent', 'tool-subagent', 'workflow-ptc', 'tool-workflow']
    if (config.items.length !== names.length || !config.items.every((child, i) => isMap(child)
      && child.get('name') === `@deepseek-ai/dsh-${names[i]}`
      && child.get('id') === (i === 2 ? 'tool-subagent-fork' : names[i]))) continue
    plugins.items.splice(index, 1, ...config.items.slice(0, 3))
    changed = true
  }
  return changed
}

/** Migrate explicit legacy routes only. Leave absent choices to the new runtime defaults. */
function migrateModelAndPresetRows(document: Document, reject: (row: string) => void): boolean {
  const root = document.contents
  if (!isSeq(root)) return false
  const rows = root.items.flatMap((row) => {
    if (!isMap(row)) return []
    const insert = row.get('insert', true)
    return isSeq(insert) ? [row, ...insert.items.filter(item => isMap(item))] : [row]
  })
  let changed = false
  const slots = new Map<string, Record<string, unknown>>()
  function route(task: string, config: Record<string, unknown>): void {
    const id = `auxiliary-model-${task}`
    if (rows.some(row => row.get('id') === id)
      || (slots.has(id) && JSON.stringify(slots.get(id)) !== JSON.stringify(config))) {
      reject(id)
      return
    }
    slots.set(id, config)
  }
  for (const row of rows) {
    const id = row.get('id', true)
    const config = row.get('config', true)
    if (!isScalar(id) || id.tag || typeof id.value !== 'string' || !isMap(config)) continue
    const key = id.value
    if (row.get('name') === '@deepseek-ai/dsh-agent-preset' || key.startsWith('preset-')) {
      if (migratePresetPlugins(config.get('plugins', true))) changed = true
      continue
    }
    const literal = (field: string): string | undefined => {
      const value = config.get(field, true)
      return isScalar(value) && !value.tag && !value.anchor && typeof value.value === 'string' && value.value.trim()
        ? value.value : undefined
    }
    if ((key === 'session-title-llm' || key === 'optional-session-title-all-prompts')
      && (config.has('provider') || config.has('model'))) {
      const provider = literal('provider')
      const model = literal('model')
      if (!provider || !model || config.anchor) { reject(key); continue }
      route('session-title', { model: { provider, model } })
      config.delete('provider')
      config.delete('model')
      changed = true
    }
    if (key === 'timeline-experimental' && config.has('reportReasoningEffort')) {
      const reasoningEffort = literal('reportReasoningEffort')
      if (!reasoningEffort || config.anchor) { reject(key); continue }
      route('timeline-report', { model: 'primary', reasoningEffort })
      config.delete('reportReasoningEffort')
      changed = true
    }
    if (key !== 'translator' && key !== 'cot-translation') continue
    const provider = literal('provider')
    if (provider === 'deepseek-account' || provider === 'deepseek-official') {
      if (config.anchor) { reject(key); continue }
      route('translation', { model: { provider, model: 'deepseek-flash' }, reasoningEffort: 'off' })
      config.set('provider', 'llm')
      changed = true
    }
    if (key !== 'translator') continue
    for (const suffix of ['TimeoutMs', 'MaxOutputTokens']) {
      const oldKey = `deepseek${suffix}`
      const newKey = `llm${suffix}`
      if (!config.has(oldKey)) continue
      const value = config.get(oldKey, true)
      if (config.anchor || config.has(newKey) || !isScalar(value) || value.tag || typeof value.value !== 'number') {
        reject(key)
        continue
      }
      config.set(newKey, value)
      config.delete(oldKey)
      changed = true
    }
  }
  for (const [id, config] of slots) root.add(document.createNode({ id, config }))
  return changed
}

/**
 * Check other Profiles before migrating their shared home patch under the Web mutation lease.
 * @param home Active data directory containing Profile mutation leases.
 * @returns Whether a live, unreadable, or malformed non-Web writer prevents shared-home edits.
 */
export async function legacyConfigExternalWriterActive(home: string): Promise<boolean> {
  let files: string[]
  try { files = await readdir(join(home, 'plugin-snapshots/v1')) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    return true
  }
  return files.some((file) => {
    const match = /^\.profile-plugin-mutation\.([A-Za-z0-9._~-]{1,64})\.lock$/u.exec(file)
    return match !== null && match[1] !== 'web' && inspectProfileMutationLock(home, match[1]).active
  })
}

/**
 * Inspect local user patches without evaluating expressions or inferring a replacement tools mode.
 * Only literal instruction roots equal to the active process home qualify for field removal.
 * A known bridge's literal flow toggle may change to block form without changing its configuration.
 * @param home Directory containing the patches being inspected, including a startup candidate.
 * @param activeHome Process home whose instruction semantics the user selected.
 * @param toolsMode Effective environment override, when present.
 * @returns Blocking issues and exact proposed patch bytes; no files are changed.
 */
export async function inspectLegacyConfig(home: string, activeHome: string, toolsMode?: string): Promise<LegacyConfigPlan> {
  const issues: LegacyConfigIssue[] = toolsMode === 'both'
    ? [{ code: 'desktop.legacy-tools-mode', file: 'DSH_TOOLS_MODE', row: 'tools' }] : []
  const changes: Array<{ file: string; before: string; after: string }> = []
  for (const file of PATCHES) {
    const path = join(home, file)
    let before: string
    try {
      const stat = await lstat(path)
      if (!stat.isFile() || stat.size > 1024 * 1024) {
        issues.push({ code: 'desktop.legacy-config-invalid', file, row: '' }); continue
      }
      before = await readFile(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
      issues.push({ code: 'desktop.legacy-config-invalid', file, row: '' }); continue
    }
    const document = parseDocument(before, {
      customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }],
    })
    if (document.errors.length > 0 || !isSeq(document.contents)) {
      issues.push({ code: 'desktop.legacy-config-invalid', file, row: '' }); continue
    }
    const visit = (node: unknown): boolean => {
      if (isSeq(node)) return node.items.map(visit).some(Boolean)
      if (!isMap(node)) return false
      let changed = false
      const id = node.get('id')
      const name = node.get('name')
      const row = typeof id === 'string' ? id : typeof name === 'string' ? name : ''
      const instruction = name === '@deepseek-ai/dsh-agent-instructions' || id === 'agent-instructions'
      const tools = name === '@deepseek-ai/dsh-tools' || name === '@deepseek-ai/dsh-agent-tool-presentation'
        || id === 'tools' || id === 'tool-presentation'
      const config = node.get('config', true)
      if (isMap(config)) {
        if (tools && config.get('mode') === 'both') issues.push({ code: 'desktop.legacy-tools-mode', file, row })
        if (instruction && config.has('dshHome')) {
          const value = config.get('dshHome', true)
          if (isScalar(value) && value.tag === undefined && typeof value.value === 'string'
            && explicitHome(value.value) === resolve(activeHome)) {
            config.delete('dshHome')
            changed = true
          } else issues.push({ code: 'desktop.legacy-instruction-home', file, row })
        }
      }
      const children = node.items.map(pair => visit(pair.value))
      return changed || children.some(Boolean)
    }
    const migrated = migrateModelAndPresetRows(document, (row) => {
      issues.push({ code: 'desktop.legacy-config-invalid', file, row })
    })
    const legacyChanged = visit(document.contents) || migrated
    let after = legacyChanged ? String(document) : before
    if (file === 'profiles/web/cordis.patch.yml') after = blockBridgePatch(after)
    if (after !== before) changes.push({ file, before, after })
  }
  return { issues, changes }
}

/**
 * Apply an inspected plan inside the Desktop startup candidate after saving original bytes.
 * A changed candidate or any unresolved issue refuses the migration. Backups never include other data.
 * @param candidateHome Mutation-owned candidate containing copied user patches.
 * @param activeHome Original home receiving private content-addressed configuration backups.
 * @param plan Read-only inspection of the same candidate.
 * @returns Number of rewritten configuration files; an already migrated candidate returns zero.
 */
export async function migrateLegacyConfigCandidate(candidateHome: string, activeHome: string, plan: LegacyConfigPlan): Promise<number> {
  if (plan.issues.length > 0) throw new Error('desktop: legacy configuration requires an explicit user decision')
  if (plan.changes.some(change => change.file === 'cordis.patch.yml') && await legacyConfigExternalWriterActive(activeHome)) {
    throw new Error('desktop: another Profile writer prevents migration of the shared home patch')
  }
  for (const change of plan.changes) {
    if (!PATCHES.some(file => file === change.file)) throw new Error('desktop: unsupported legacy configuration file')
    if (await readFile(join(candidateHome, change.file), 'utf8') !== change.before) {
      throw new Error('desktop: legacy configuration changed after inspection')
    }
  }
  const directory = join(activeHome, 'diagnostics', 'config-backups')
  if (plan.changes.length > 0) {
    // Validate each home-relative ancestor before creating its child. A recursive
    // mkdir followed by checking only the leaf follows a diagnostics symlink.
    for (const ancestor of [activeHome, join(activeHome, 'diagnostics'), directory]) {
      if (ancestor !== activeHome) {
        try { await mkdir(ancestor, { mode: 0o700 }) }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
      }
      const stat = await lstat(ancestor)
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('desktop: unsafe legacy configuration backup directory')
    }
  }
  for (const change of plan.changes) {
    const digest = createHash('sha256').update(change.before).digest('hex')
    const backup = join(directory, `${change.file.replaceAll('/', '-')}.${digest}.yml`)
    try { await writeFile(backup, change.before, { flag: 'wx', mode: 0o600 }) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      const stat = await lstat(backup)
      if (!stat.isFile() || stat.isSymbolicLink() || await readFile(backup, 'utf8') !== change.before) throw error
    }
    await writeFileAtomic(join(candidateHome, change.file), change.after, { mode: 0o600 })
  }
  return plan.changes.length
}
