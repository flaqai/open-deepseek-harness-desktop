/** Verify offline browser connectors without importing or starting their services. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, relative, sep } from 'node:path'

/** Desktop-carried providers; their Profile bundles remain opt-in. */
export const PREINSTALLED_BROWSER_PROVIDERS = [
  '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp',
  '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp',
]

function manifest(anchor, name, root) {
  for (const directory of createRequire(anchor).resolve.paths(name) ?? []) {
    const path = join(directory, name, 'package.json')
    const location = relative(root, path)
    if (location === '..' || location.startsWith(`..${sep}`)) continue
    if (existsSync(path)) {
      const value = JSON.parse(readFileSync(path, 'utf8'))
      if (value.name !== name) throw new Error(`browser preinstall: wrong package identity at ${path}`)
      return { path, value }
    }
  }
  throw new Error(`browser preinstall: missing offline dependency ${name}`)
}

/**
 * Check exact provider and external dependency identities, and reject bundled browser executables.
 * @param {string} root Expanded Harness package root after production deployment and pruning.
 * @returns {void} Returns after offline dependencies and the browser-free resource policy pass.
 */
export function verifyPreinstalledBrowserProviders(root) {
  const anchor = join(root, 'package.json')
  const version = JSON.parse(readFileSync(anchor, 'utf8')).version
  const bundle = manifest(anchor, '@deepseek-ai/dsh-browser-use-bundle', root)
  if (bundle.value.version !== version) throw new Error('browser preinstall: optional bundle does not match Harness')
  manifest(anchor, '@deepseek-ai/dsh-browser-use', root)
  const providers = [
    [PREINSTALLED_BROWSER_PROVIDERS[0], '@playwright/mcp'],
    [PREINSTALLED_BROWSER_PROVIDERS[1], 'chrome-devtools-mcp'],
  ]
  for (const [name, dependency] of providers) {
    const provider = manifest(anchor, name, root)
    if (provider.value.version !== version) throw new Error(`browser preinstall: ${name} does not match Harness ${version}`)
    const installed = manifest(provider.path, dependency, root)
    if (installed.value.version !== provider.value.dependencies[dependency]) {
      throw new Error(`browser preinstall: ${dependency} does not match the reviewed provider dependency`)
    }
  }
  const forbidden = new Set(['chrome', 'chrome.exe', 'headless_shell', 'headless_shell.exe', 'Google Chrome', 'Chromium'])
  function visit(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory() || entry.isSymbolicLink()) {
        const scope = basename(directory)
        if ((scope === '@deepseek-ai' && [
          'dsh-computer-use-native-bundle',
          'dsh-experimental-computer-use-cua-driver-native',
          'dsh-experimental-computer-use-cua-driver-mcp',
        ].includes(entry.name)) || (scope === '@trycua' && /^cua-driver(?:-|$)/u.test(entry.name))) {
          throw new Error(`desktop preinstall: unexpected community provider ${scope}/${entry.name}`)
        }
        if (entry.isSymbolicLink()) continue
        if (entry.name === 'ms-playwright') throw new Error('browser preinstall: bundled browser cache is forbidden')
        visit(join(directory, entry.name))
      } else if (entry.isFile() && forbidden.has(entry.name)) {
        throw new Error(`browser preinstall: bundled browser executable is forbidden: ${entry.name}`)
      }
    }
  }
  visit(root)
}

/**
 * Check the built-in Computer Use service through the Web bundle without activating any driver.
 * @param {string} root Expanded Harness runtime root after deployment and pruning.
 * @returns {void} Returns after matching both official packages against the deployed version.
 */
export function verifyPreinstalledComputerUse(root) {
  const anchor = join(root, 'package.json')
  const version = JSON.parse(readFileSync(anchor, 'utf8')).version
  const web = manifest(anchor, '@deepseek-ai/dsh-web-app', root)
  const cua = manifest(web.path, '@deepseek-ai/dsh-cua', root)
  if (!version || web.value.version !== version || cua.value.version !== version) {
    throw new Error('desktop preinstall: built-in Computer Use does not match Harness')
  }
}
