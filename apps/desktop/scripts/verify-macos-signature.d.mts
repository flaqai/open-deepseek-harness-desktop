/** Verify the signed runtime against its expected Developer ID identity and team. */
export function verifyMacOSRuntimeCode(path: string, expected: { signingIdentity: string; teamId: string }): void
