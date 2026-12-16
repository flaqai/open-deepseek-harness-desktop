/** Desktop-carried providers whose Profile bundles remain opt-in. */
export const PREINSTALLED_BROWSER_PROVIDERS: readonly [string, string]
/**
 * Verify expanded browser connector dependencies without importing their code.
 * @param root Expanded Harness runtime root after deployment and pruning.
 * @returns Returns after identities and the browser-free payload policy pass.
 */
export function verifyPreinstalledBrowserProviders(root: string): void

/**
 * Verify built-in Computer Use without activating any driver.
 * @param root Expanded Harness runtime root after deployment and pruning.
 * @returns Returns after the Web bundle and Computer Use version checks pass.
 */
export function verifyPreinstalledComputerUse(root: string): void
