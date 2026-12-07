/** Remove non-production workspace symlinks left by legacy deploy. */
export function removeExtraneousWorkspaceLinks(
  nodeModules: string,
  workspaceNames: Iterable<string>,
  productionNames: Iterable<string>,
): Promise<number>
