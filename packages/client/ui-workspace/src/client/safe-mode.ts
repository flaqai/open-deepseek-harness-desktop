import type { ISessions } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

/** Only supplied to the authenticated desktop renderer. Never take a prompt from a URL. */
interface RepairContext {
  readonly incidentId: string
  readonly message: string
  readonly isolated: boolean
  readonly sessionId?: string
  readonly accepted?: boolean
}

interface SafeBridge {
  getContext(): Promise<RepairContext | null>
  record(incidentId: string, sessionId: string, accepted: boolean): Promise<void>
  returnToDiagnostics(): Promise<void>
  recheck(): Promise<string>
}

/** Session model availability used before submitting the repair summary. */
export interface RepairModels {
  directoryFor(id: SessionId): { load(): Promise<{ routable: boolean | null }> }
}

/** State displayed by the persistent recovery bar. */
export interface RepairState {
  isolated: boolean
  phase: 'opening' | 'model' | 'failed' | 'accepted'
  draft: string
}

interface Navigation {
  openSession(id: SessionId): void
}

/** Drives one desktop incident. The desktop owns durable IDs across renderer reloads. */
export class SafeMode {
  /** The bar stays hidden until the desktop supplies an incident. */
  readonly state = createSnapshotStore<RepairState | null>(null)
  private pending: Promise<void> | undefined
  private incident: RepairContext | undefined
  private models: RepairModels | undefined

  constructor(
    private readonly bridge: SafeBridge,
    private readonly sessions: Pick<ISessions, 'create' | 'using'>,
    private readonly navigation: Navigation,
    private readonly signal: AbortSignal,
  ) {}

  /** Bind the selector's own provider catalog as its optional service mounts.
   * @param models Provider directory for the current runtime.
   * @returns A cleanup function for this particular binding.
   */
  bindModels(models: RepairModels): () => void {
    this.models = models
    if (this.state.getSnapshot()?.phase === 'model') void this.open()
    return () => { if (this.models === models) this.models = undefined }
  }

  /** A normal desktop window keeps its standard navigation restoration.
   * @returns Whether recovery owns the initial navigation.
   */
  async initialize(): Promise<boolean> {
    const incident = await this.bridge.getContext()
    if (incident === null) return false
    if (this.signal.aborted) return true
    this.incident = incident
    await this.open()
    return true
  }

  /** Join rapid clicks, and never switch the prompt target to the selected ordinary chat. */
  open(): Promise<void> {
    if (this.pending !== undefined) return this.pending
    this.pending = this.openOnce().catch(() => {
      if (!this.signal.aborted) this.publish('failed')
    }).finally(() => { this.pending = undefined })
    return this.pending
  }

  /** Identify the dedicated session for this incident.
   * @param id Session being opened.
   * @returns Whether it belongs to this repair.
   */
  isRepairSession(id: SessionId): boolean { return this.incident?.sessionId === id }
  /** Check the Profile without applying changes.
   * @returns The desktop Profile check result.
   */
  recheck(): Promise<string> { return this.bridge.recheck() }
  /** Return to Diagnostics after the desktop checks active tasks. */
  back(): Promise<void> { return this.bridge.returnToDiagnostics() }

  private publish(phase: RepairState['phase']): void {
    const incident = this.incident
    if (incident === undefined || this.signal.aborted) return
    this.state.set({
      isolated: incident.isolated, phase,
      draft: phase === 'accepted' ? '' : incident.message,
    })
  }

  private async openOnce(): Promise<void> {
    const incident = this.incident
    if (incident === undefined || this.signal.aborted) return
    this.publish('opening')
    const id = incident.sessionId as SessionId | undefined
      ?? await this.sessions.create({ agentPreset: 'desktop-repair' })
    this.incident = { ...incident, sessionId: id }
    this.signal.throwIfAborted()
    if (!incident.accepted) await this.bridge.record(incident.incidentId, id, false)
    this.signal.throwIfAborted()
    this.navigation.openSession(id)
    if (incident.accepted) {
      this.publish('accepted')
      return
    }
    await this.sessions.using(id, { source: 'workspaceOperation', signal: this.signal }, async (reference) => {
      const binding = await reference.ready
      this.signal.throwIfAborted()
      const available = await this.models?.directoryFor(id).load().catch(() => undefined)
      if (available?.routable !== true) {
        this.publish('model')
        return
      }
      this.signal.throwIfAborted()
      // Never deliver diagnostics to a stale receipt's ordinary Session or a changed preset.
      if (binding.session.projections.faceOf('agentPreset').getSnapshot() !== 'desktop-repair') {
        this.publish('failed')
        return
      }
      const result = await binding.session.prompt(
        [{ type: 'text', text: incident.message }], 'queue', this.signal, incident.incidentId as SessionRequestId,
      )
      if (!result.ok) {
        this.publish('failed')
        return
      }
      this.incident = { ...incident, sessionId: id, accepted: true }
      await this.bridge.record(incident.incidentId, id, true)
      this.publish('accepted')
    })
  }
}

/** Read the desktop capability only where a window exists.
 * @returns The preload bridge, if available.
 */
export function safeModeBridge(): SafeBridge | undefined {
  return (globalThis as typeof globalThis & { dshSafeMode?: SafeBridge }).dshSafeMode
}
