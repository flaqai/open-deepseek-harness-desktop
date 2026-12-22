import { describe, expect, it, vi } from 'vitest'
import { normalizeDesktopPreferences, parseDesktopPreferencesPatch } from '../src/preferences.ts'
import { SummonShortcut } from '../src/summon-shortcut.ts'

const first = 'CommandOrControl+Shift+Space'
const second = 'CommandOrControl+Alt+J'

function setup() {
  const bindings = new Map<string, () => void>()
  const show = vi.fn()
  const save = vi.fn()
  const owner = new SummonShortcut({
    register: (key, callback) => {
      if (bindings.has(key)) return false
      bindings.set(key, callback)
      return true
    },
    unregister: (key) => { bindings.delete(key) },
  }, show)
  return { bindings, owner, show, save }
}

describe('global summon shortcut', () => {
  it('only accepts the desktop choices as independent patches', () => {
    for (const summonShortcut of ['', first, second]) {
      expect(parseDesktopPreferencesPatch({ summonShortcut })).toEqual({ summonShortcut })
      expect(normalizeDesktopPreferences({ summonShortcut }).summonShortcut).toBe(summonShortcut)
    }
    expect(() => parseDesktopPreferencesPatch({ summonShortcut: first, notificationsEnabled: true })).toThrow()
    expect(() => parseDesktopPreferencesPatch({ summonShortcut: 'A' })).toThrow()
    expect(normalizeDesktopPreferences({ summonShortcut: 'Alt+F4' }).summonShortcut).toBeUndefined()
  })

  it('retains the old binding on conflict and unregisters only its own shortcuts', () => {
    const { owner, bindings, show, save } = setup()
    bindings.set(second, vi.fn())
    expect(owner.change(first, save)).toBe(true)
    expect(owner.change(second, save)).toBe(false)
    expect(owner.unavailable).toBe(second)
    expect(save).toHaveBeenCalledOnce()
    bindings.get(first)?.()
    expect(show).toHaveBeenCalledOnce()
    owner.dispose()
    owner.dispose()
    expect([...bindings.keys()]).toEqual([second])
  })

  it('rolls back failed writes, supports retry, replacement and disabling', () => {
    const { owner, bindings, save } = setup()
    bindings.set(first, vi.fn())
    expect(owner.change(first, save)).toBe(false)
    bindings.delete(first)
    expect(owner.change(first, save)).toBe(true)
    expect(owner.unavailable).toBe('')
    expect(() => owner.change(second, () => { throw new Error('disk full') })).toThrow('disk full')
    expect([...bindings.keys()]).toEqual([first])
    expect(owner.change(second, save)).toBe(true)
    expect([...bindings.keys()]).toEqual([second])
    expect(owner.change('', save)).toBe(true)
    expect(bindings.size).toBe(0)
  })
})
