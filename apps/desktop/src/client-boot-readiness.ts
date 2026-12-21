type Phase = 'client' | 'event-dispatch'

/** Buffer early shell signals until the Web boot audit and first mount both succeed. */
export class ClientBootReadiness {
  #state: 'idle' | 'checking' | 'mounted' = 'idle'
  readonly #pending = new Set<Phase>()

  constructor(
    private readonly send: (phase: Phase) => void,
    private readonly isolate: (name: string, request: string) => Promise<boolean>,
  ) {}

  ready(phase: Phase): void {
    if (this.#state === 'checking') this.#pending.add(phase)
    else this.send(phase)
  }

  /** Only the initial boot kernel can claim this document's recovery handle. */
  begin() {
    if (this.#state !== 'idle') return
    this.#state = 'checking'
    let attempted = false
    return {
      isolate: async (name: string, request: string): Promise<boolean> => {
        if (this.#state !== 'checking' || attempted) return false
        attempted = true
        return this.isolate(name, request)
      },
      mounted: (): void => {
        if (this.#state !== 'checking') return
        this.#state = 'mounted'
        for (const phase of this.#pending) this.send(phase)
        this.#pending.clear()
      },
    }
  }
}
