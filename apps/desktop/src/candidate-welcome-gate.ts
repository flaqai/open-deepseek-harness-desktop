/** Share one client navigation between candidate verification and workspace entry. */
export class CandidateWelcomeGate {
  #pending: (() => Promise<void>) | undefined

  async serverReady(
    url: string,
    verifyingCandidate: boolean,
    actions: {
      loadClient(url: string): Promise<void>
      openWelcome(url: string, ensureLoaded: () => Promise<void>): Promise<void>
    },
  ): Promise<void> {
    let navigation: Promise<void> | undefined
    const ensureLoaded = (): Promise<void> => navigation ??= actions.loadClient(url)
    const welcome = (): Promise<void> => actions.openWelcome(url, ensureLoaded)
    this.#pending = verifyingCandidate ? welcome : undefined
    if (verifyingCandidate) await ensureLoaded()
    else await welcome()
  }

  async committed(): Promise<void> {
    const welcome = this.#pending
    this.#pending = undefined
    await welcome?.()
  }

  rolledBack(): void {
    this.#pending = undefined
  }
}
