import type { DesktopProfileMutation } from './desktop-profile-mutation/mutation.ts'
import { disableRecoveryPlugin, isRecoveryPluginPackageName, readRecoveryPluginInventory } from './recovery-plugins.ts'

interface RecoveryOwner {
  readonly home: string
  readonly mutation: Pick<DesktopProfileMutation, 'applyManaged' | 'observeHarness' | 'awaitingReadiness' | 'recoveryRequired' | 'hasCandidate'>
  current(): boolean
  idle(): Promise<boolean>
  disabled(name: string, request: string): Promise<void>
}

/** One automatic change per desktop launch. A second failure must never cascade into bulk disablement. */
export class ClientPluginRecovery {
  #attempted = false

  async recover(owner: RecoveryOwner, name: unknown, request: unknown): Promise<boolean> {
    if (!isRecoveryPluginPackageName(name) || name.length > 214 || name.startsWith('@deepseek-ai/')
      || typeof request !== 'string' || request.length > 256
      || !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9_~-][a-z0-9._~-]*)*$/iu.test(request)) return false
    const { mutation } = owner
    if (!owner.current() || mutation.recoveryRequired || mutation.hasCandidate) return false
    const inventory = await readRecoveryPluginInventory(owner.home)
    if (!inventory.plugins.some(plugin => plugin.packageName === name && plugin.enabled && plugin.installation === 'installed')
      || !owner.current()) return false
    if (mutation.awaitingReadiness) {
      mutation.observeHarness({ type: 'failed', error: new Error(`Client module unavailable for ${name}: ${request}`) })
      return true
    }
    if (!await owner.idle() || !owner.current() || this.#attempted) return false
    this.#attempted = true
    await mutation.applyManaged({
      operation: 'client-module-unavailable',
      run: async ({ home }) => {
        await disableRecoveryPlugin(home, name)
      },
      beforeActivation: async () => {
        // Copying and validating a large Profile can take long enough for work to start in another window.
        if (!owner.current() || !await owner.idle() || !owner.current()) {
          throw new Error('desktop: client plugin recovery no longer owns an idle startup')
        }
      },
    })
    await owner.disabled(name, request)
    return true
  }
}
