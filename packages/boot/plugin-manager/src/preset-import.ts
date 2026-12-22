/** Append a data-only preset declaration under the profile change lock. */
import { readFile, unlink } from 'node:fs/promises'
import { isAlias, isMap, isScalar, isSeq, parseDocument, visit } from 'yaml'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { composeEntries, readProfilePatches, type ProfileContext } from '@deepseek-ai/dsh-app-boot'
import { flatten } from './patch.ts'

const presetModule = '@deepseek-ai/dsh-agent-preset'
const forbidden = new Set(['__proto__', 'prototype', 'constructor', '__jsExpr', '<<'])
// Keep the exact conditions shipped with the built-in compositions. User code is never accepted.
const conditions = new Set([
  "process.platform === 'win32'", "process.platform !== 'win32'", "!ctx.get('profileContext')",
  "process.getBuiltinModule('node:path').join(process.getBuiltinModule('node:path').dirname(process.getBuiltinModule('node:module').createRequire(baseUrl).resolve('@deepseek-ai/dsh-agent-preset/package.json')), 'skills')",
])
const jsTag = { tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }

function checkRows(value: unknown, modules: Set<string>, collecting: boolean): void {
  if (!Array.isArray(value)) throw new Error('Expected a list of preset plugins')
  for (const item of value as unknown[]) {
    if (!item || typeof item !== 'object') throw new Error('Invalid preset plugin')
    const row = item as Record<string, unknown>
    if (typeof row.name !== 'string') throw new Error('Invalid preset plugin')
    if (row.name === 'cordis:group' && row.group === true) checkRows(row.config, modules, collecting)
    else if (collecting) modules.add(row.name)
    else if (row.group || !/^@deepseek-ai\/dsh-[a-z0-9-]+(?:\/tools)?$/u.test(row.name) || !modules.has(row.name)) {
      throw new Error('Only DSH plugins used by local presets can be imported')
    }
  }
}

async function readPatch(path: string): Promise<string | undefined> {
  try { return await readFile(path, 'utf8') }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return undefined
  }
}

/** Write only one new declaration. Roll back our write if a live reload fails.
 * @param profile Locked target profile.
 * @param id New identity for the declaration.
 * @param name Display name.
 * @param description Preset description.
 * @param content YAML list of child plugins.
 * @param reload Apply the updated profile under the same lock.
 */
export async function importPreset(
  profile: ProfileContext, id: string, name: string, description: string, content: string, reload: () => Promise<void>,
): Promise<void> {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(id)
    || typeof name !== 'string' || name.length > 160 || typeof description !== 'string' || description.length > 4096
    || typeof content !== 'string' || content.length > 524288) throw new Error('Invalid preset metadata')
  const plugins = parseDocument(content, { customTags: [jsTag] })
  if (plugins.errors.length || plugins.warnings.length || !isSeq(plugins.contents) || !plugins.contents.items.length) {
    throw new Error('Invalid preset YAML')
  }
  visit(plugins, (_, node, path) => {
    if (path.length > 64 || isAlias(node)) throw new Error('Aliases and deeply nested presets are not supported')
    if (isMap(node)) {
      for (const { key } of node.items) {
        if (!isScalar(key) || typeof key.value !== 'string' || forbidden.has(key.value)) throw new Error('Invalid preset key')
      }
    }
    if ((isScalar(node) || isMap(node) || isSeq(node)) && (node.anchor || (node.tag !== undefined
      && !(isScalar(node) && node.tag === jsTag.tag && typeof node.value === 'string' && conditions.has(node.value))))) {
      throw new Error('Unsupported preset expression or tag')
    }
  })
  const modules = new Set<string>()
  for (const entry of flatten(composeEntries([readProfilePatches('dsh', profile)]))) {
    const config = entry.config as { id?: string; plugins?: unknown } | undefined
    if (entry.id === `preset-${id}` || (entry.name === presetModule && config?.id === id)) throw new Error('Preset ID in use')
    if (entry.name === presetModule && Array.isArray(config?.plugins)) checkRows(config.plugins, modules, true)
  }
  checkRows(plugins.toJS(), modules, false)
  const before = await readPatch(profile.patchPath)
  const document = parseDocument(before ?? '[]', { customTags: [jsTag] })
  if (document.errors.length || document.warnings.length || !isSeq(document.contents)) throw new Error('Invalid profile patch')
  document.add({ insert: [{ id: `preset-${id}`, name: presetModule, config: { id, name, description, plugins: plugins.contents } }] })
  const written = String(document)
  await writeFileAtomic(profile.patchPath, written, { mode: 0o600 })
  try { await reload() }
  catch (error) {
    if (await readPatch(profile.patchPath) === written) {
      if (before === undefined) await unlink(profile.patchPath)
      else await writeFileAtomic(profile.patchPath, before, { mode: 0o600 })
    }
    throw error
  }
}
