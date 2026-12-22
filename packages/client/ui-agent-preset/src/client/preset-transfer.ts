/** Portable declarations contain display metadata and the child list, never session history or package files. */
export interface PortablePreset {
  id: string
  name: string
  description: string
  content: string
}

/** Transfer file size limit in bytes. */
export const maxPresetBytes = 1024 * 1024
/** Accept only portable preset identifiers. */
export const presetIdPattern = /^[a-z0-9][a-z0-9-]{0,63}$/u
const format = 'dsh-agent-preset'

/** Restrict the transfer envelope to known fields.
 * @param preset Reviewed declaration.
 * @returns Versioned JSON for export.
 */
export function serializePreset(preset: PortablePreset): string {
  const { id, name, description, content } = preset
  return JSON.stringify({ format, version: 1, id, name, description, content }, null, 2)
}

/** Parse an untrusted file for preview. The profile owner validates plugin rows independently.
 * @param source Local file text.
 * @returns Parsed metadata and YAML for review.
 */
export function parsePreset(source: string): PortablePreset {
  const data: unknown = JSON.parse(source)
  if (data && typeof data === 'object') {
    const { format: kind, version, id, name, description, content } = data as Record<string, unknown>
    if (kind === format && version === 1 && typeof id === 'string' && presetIdPattern.test(id)
      && typeof name === 'string' && name.length <= 160 && typeof description === 'string' && description.length <= 4096
      && typeof content === 'string' && content.trim() && content.length <= 524288) return { id, name, description, content }
  }
  throw new Error('Invalid preset')
}

/** Download a declaration through the normal browser or desktop download handler.
 * @param preset Declaration selected for export.
 */
export function downloadPreset(preset: PortablePreset): void {
  const file = new Blob([serializePreset(preset)], { type: 'application/json' })
  if (file.size > maxPresetBytes) throw new Error('Preset too large')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `${preset.id}.dshpreset.json`
  try { link.click() } finally { setTimeout(() => { URL.revokeObjectURL(link.href) }, 1000) }
}
