type ShortcutRegistry = Pick<typeof import('electron').globalShortcut, 'register' | 'unregister'>

/** Own just the desktop's global summon accelerator, leaving other registrations intact. */
export class SummonShortcut {
  #active = ''
  #unavailable = ''

  readonly #shortcuts: ShortcutRegistry
  readonly #show: () => void

  constructor(shortcuts: ShortcutRegistry, show: () => void) {
    this.#shortcuts = shortcuts
    this.#show = show
  }

  /** Most recent registration failure, never persisted. */
  get unavailable(): string { return this.#unavailable }

  /** Reserve the new binding before saving, then release the previous one. */
  change(next: string, save: () => void): boolean {
    const previous = this.#active
    if (next && next !== previous) {
      let registered = false
      try {
        registered = this.#shortcuts.register(next, () => {
          if (this.#active === next) this.#show()
        })
      } catch (error) {
        console.warn('desktop: global shortcut registration failed', error)
      }
      if (!registered) {
        this.#unavailable = next
        return false
      }
    }
    try {
      save()
    } catch (error) {
      if (next && next !== previous) this.#shortcuts.unregister(next)
      throw error
    }
    this.#active = next
    this.#unavailable = ''
    if (previous && previous !== next) this.#shortcuts.unregister(previous)
    return true
  }

  /** Release only the accelerator registered by this owner. */
  dispose(): void {
    const previous = this.#active
    this.#active = ''
    if (previous) this.#shortcuts.unregister(previous)
  }
}
