/** Durable preferences owned by the Electron desktop shell. */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** What an ordinary window close does. */
export type CloseBehavior = 'tray' | 'quit'

/** User-controlled desktop shell behavior. */
export interface DesktopPreferences {
  summonShortcut?: string
  closeBehavior: CloseBehavior
  notificationsEnabled: boolean
  launchAtLoginEnabled: boolean
  openBrowserOnStartup: boolean
  backgroundUpdateDownloadEnabled: boolean
}

/** Desktop preference defaults used for a new or unreadable store. */
export const DEFAULT_DESKTOP_PREFERENCES: DesktopPreferences = Object.freeze({
  closeBehavior: 'tray',
  notificationsEnabled: true,
  launchAtLoginEnabled: false,
  openBrowserOnStartup: false,
  backgroundUpdateDownloadEnabled: false,
})

/** Fields accepted by the renderer preference update bridge. */
export type DesktopPreferencesPatch = Partial<DesktopPreferences>

function isSummonShortcut(value: unknown): value is string {
  return typeof value === 'string' && (value === '' || /^CommandOrControl\+(Shift|Alt)\+(Space|J)$/u.test(value))
}

/** Normalize data read from the durable JSON file. */
export function normalizeDesktopPreferences(raw: unknown): DesktopPreferences {
  const source = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {}
  return {
    ...(isSummonShortcut(source.summonShortcut) ? { summonShortcut: source.summonShortcut } : {}),
    closeBehavior: source.closeBehavior === 'quit' || source.closeBehavior === 'tray'
      ? source.closeBehavior
      : DEFAULT_DESKTOP_PREFERENCES.closeBehavior,
    notificationsEnabled: typeof source.notificationsEnabled === 'boolean'
      ? source.notificationsEnabled
      : DEFAULT_DESKTOP_PREFERENCES.notificationsEnabled,
    launchAtLoginEnabled: typeof source.launchAtLoginEnabled === 'boolean'
      ? source.launchAtLoginEnabled
      : DEFAULT_DESKTOP_PREFERENCES.launchAtLoginEnabled,
    backgroundUpdateDownloadEnabled: typeof source.backgroundUpdateDownloadEnabled === 'boolean'
      ? source.backgroundUpdateDownloadEnabled
      : DEFAULT_DESKTOP_PREFERENCES.backgroundUpdateDownloadEnabled,
    openBrowserOnStartup: typeof source.openBrowserOnStartup === 'boolean'
      ? source.openBrowserOnStartup
      : DEFAULT_DESKTOP_PREFERENCES.openBrowserOnStartup,
  }
}

/** Validate a renderer preference patch without accepting unknown keys. */
export function parseDesktopPreferencesPatch(raw: unknown): DesktopPreferencesPatch {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TypeError('desktop: preference patch must be an object')
  }
  const source = raw as Record<string, unknown>
  const allowed = new Set(['summonShortcut', 'closeBehavior', 'notificationsEnabled', 'launchAtLoginEnabled', 'openBrowserOnStartup', 'backgroundUpdateDownloadEnabled'])
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) throw new TypeError(`desktop: unknown preference ${key}`)
  }
  const patch: DesktopPreferencesPatch = {}
  if ('summonShortcut' in source) {
    if (!isSummonShortcut(source.summonShortcut) || Object.keys(source).length !== 1) {
      throw new TypeError('desktop: invalid summon shortcut patch')
    }
    patch.summonShortcut = source.summonShortcut
  }
  if ('closeBehavior' in source) {
    if (source.closeBehavior !== 'tray' && source.closeBehavior !== 'quit') {
      throw new TypeError('desktop: closeBehavior must be tray or quit')
    }
    patch.closeBehavior = source.closeBehavior
  }
  if ('notificationsEnabled' in source) {
    if (typeof source.notificationsEnabled !== 'boolean') {
      throw new TypeError('desktop: notificationsEnabled must be boolean')
    }
    patch.notificationsEnabled = source.notificationsEnabled
  }
  if ('launchAtLoginEnabled' in source) {
    if (typeof source.launchAtLoginEnabled !== 'boolean') {
      throw new TypeError('desktop: launchAtLoginEnabled must be boolean')
    }
    patch.launchAtLoginEnabled = source.launchAtLoginEnabled
  }
  if ('openBrowserOnStartup' in source) {
    if (typeof source.openBrowserOnStartup !== 'boolean') {
      throw new TypeError('desktop: openBrowserOnStartup must be boolean')
    }
    patch.openBrowserOnStartup = source.openBrowserOnStartup
  }
  if ('backgroundUpdateDownloadEnabled' in source) {
    if (typeof source.backgroundUpdateDownloadEnabled !== 'boolean') {
      throw new TypeError('desktop: backgroundUpdateDownloadEnabled must be boolean')
    }
    patch.backgroundUpdateDownloadEnabled = source.backgroundUpdateDownloadEnabled
  }
  return patch
}

/** Read/write access to the desktop preference file. */
export interface DesktopPreferencesStore {
  read(): DesktopPreferences
  write(preferences: DesktopPreferences): void
}

/** Create an atomic JSON-backed preference store. */
export function createDesktopPreferencesStore(
  filePath: string,
  reportReadFailure: (error: unknown) => void = () => {},
): DesktopPreferencesStore {
  return {
    read() {
      try {
        return normalizeDesktopPreferences(JSON.parse(readFileSync(filePath, 'utf8')))
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
        if (code !== 'ENOENT') reportReadFailure(error)
        return { ...DEFAULT_DESKTOP_PREFERENCES }
      }
    },
    write(preferences) {
      mkdirSync(dirname(filePath), { recursive: true })
      const temporaryPath = `${filePath}.${process.pid}.tmp`
      writeFileSync(temporaryPath, `${JSON.stringify(preferences, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      renameSync(temporaryPath, filePath)
    },
  }
}
