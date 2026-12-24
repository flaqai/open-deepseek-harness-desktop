/** Prepare a self-contained Windows Harness production runtime. */

import { verifyPreinstalledBrowserProviders, verifyPreinstalledComputerUse } from './preinstalled-browser-providers.mjs'
import { matchingArchitecture } from './native-package-builds.mjs'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { cp, lstat, mkdir, readFile, readdir, realpath, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { preparePrebuiltProfile } from './prepare-prebuilt-profile.mjs'
import { nodeRuntimeArchivesByTarget, nodeVersion } from './node-runtime-pins.mjs'
import { createPackagedArchive } from './create-packaged-archive.mjs'
import { prepareWindowsInstallerTools } from './prepare-windows-installer-tools.mjs'
import { pruneDesktopRuntime, removeExtraneousWorkspaceLinks } from './runtime-file-policy.mjs'
import { preservePnpmWorkspaceState } from '../../../scripts/preserve-pnpm-workspace-state.mjs'
import { officePackageDirectories, selectOfficeEngine, verifyBundledOfficeIdentity } from '../../../scripts/libreoffice-packages.mjs'

process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1'
process.env.PUPPETEER_SKIP_DOWNLOAD = 'true'

const desktopRoot = fileURLToPath(new URL('..', import.meta.url))
const repositoryRoot = resolve(desktopRoot, '../..')
const arch = process.argv[2] ?? process.arch
if (process.platform !== 'win32' || (arch !== 'x64' && arch !== 'arm64') || arch !== process.arch) {
  throw new Error(`prepare-windows-runtime: requires native Windows ${arch}, received ${process.platform}-${process.arch}`)
}
const target = `win32-${arch}`
const outputRoot = join(repositoryRoot, '.artifacts', `desktop-runtime-win-${arch}`)
const prebuilt = join(repositoryRoot, '.artifacts', `desktop-prebuilt-win32-${arch}`)
const prebuiltArchive = join(repositoryRoot, '.artifacts', `desktop-prebuilt-win32-${arch}.tar`)
const harnessRoot = join(outputRoot, 'harness')
const runtimeRoot = join(outputRoot, 'runtime', target)
const downloads = join(repositoryRoot, '.artifacts', 'downloads')
const pnpmVersion = '11.28.5'
const nodeArchiveName = nodeRuntimeArchivesByTarget[target].name
const nodeArchiveSha256 = nodeRuntimeArchivesByTarget[target].sha256
const nodeArchive = join(downloads, nodeArchiveName)
const nodeExecutable = join(runtimeRoot, 'node.exe')
const pnpmCommand = join(runtimeRoot, 'pnpm.cmd')
const desktopRequire = createRequire(join(desktopRoot, 'package.json'))
const pnpmManifestPath = desktopRequire.resolve('pnpm')
const pnpmEntry = join(dirname(pnpmManifestPath), 'bin', 'pnpm.mjs')
const stagedPnpmEntry = join(runtimeRoot, 'node_modules', 'pnpm', 'bin', 'pnpm.mjs')


function run(command, args, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? repositoryRoot,
      env: options.env ?? process.env,
      stdio: options.stdio ?? 'inherit',
      windowsHide: true,
      shell: options.shell ?? false,
    })
    child.once('error', reject)
    child.once('close', (code, signal) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`${command} failed with code ${String(code)} signal ${String(signal)}`))
    })
  })
}

async function sha256(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

async function ensureNodeArchive() {
  await mkdir(downloads, { recursive: true })
  if (existsSync(nodeArchive) && await sha256(nodeArchive) === nodeArchiveSha256) return
  await rm(nodeArchive, { force: true })
  const url = `https://nodejs.org/dist/v${nodeVersion}/${nodeArchiveName}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`prepare-windows-runtime: failed to download ${url}: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const actual = createHash('sha256').update(data).digest('hex')
  if (actual !== nodeArchiveSha256) {
    throw new Error(`prepare-windows-runtime: Node archive checksum mismatch: expected ${nodeArchiveSha256}, received ${actual}`)
  }
  await writeFile(nodeArchive, data)
}

async function stageNodeRuntime() {
  await ensureNodeArchive()
  const extractedRoot = join(outputRoot, 'node-extract')
  await mkdir(extractedRoot, { recursive: true })
  await run('tar', ['-xf', nodeArchive, '-C', extractedRoot])
  await mkdir(dirname(runtimeRoot), { recursive: true })
  await rename(join(extractedRoot, `node-v${nodeVersion}-win-${arch}`), runtimeRoot)
  await rm(extractedRoot, { recursive: true, force: true })
  await rm(join(runtimeRoot, 'node_modules', 'npm'), { recursive: true, force: true })
  for (const name of ['npm', 'npm.cmd', 'npx', 'npx.cmd']) await rm(join(runtimeRoot, name), { force: true })
}

async function firstSymlink(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    const metadata = await lstat(path)
    if (metadata.isSymbolicLink()) return path
    if (metadata.isDirectory()) {
      const nested = await firstSymlink(path)
      if (nested !== undefined) return nested
    }
  }
  return undefined
}

async function materializeLinks() {
  const nodeModules = join(harnessRoot, 'node_modules')
  let link = await firstSymlink(nodeModules)
  while (link !== undefined) {
    const segments = relative(nodeModules, link).split(sep)
    const binIndex = segments.lastIndexOf('.bin')
    if (binIndex >= 0) {
      const binRoot = join(nodeModules, ...segments.slice(0, binIndex + 1))
      if ((await lstat(binRoot)).isSymbolicLink()) await unlink(binRoot)
      else await rm(binRoot, { recursive: true, force: true })
    } else {
      const source = await realpath(link)
      await unlink(link)
      await mkdir(dirname(link), { recursive: true })
      await cp(source, link, { recursive: true, dereference: true })
    }
    link = await firstSymlink(nodeModules)
  }
  const binRoot = join(nodeModules, '.bin')
  if (existsSync(binRoot)) {
    if ((await lstat(binRoot)).isSymbolicLink()) await unlink(binRoot)
    else await rm(binRoot, { recursive: true, force: true })
  }
}

async function indexWorkspacePackages(directory, packages, depth = 0) {
  if (depth > 4) return
  const manifestPath = join(directory, 'package.json')
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    if (typeof manifest.name === 'string') packages.set(manifest.name, { directory, manifest })
  }
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || ['.artifacts', '.git', 'lib', 'node_modules'].includes(entry.name)) continue
    await indexWorkspacePackages(join(directory, entry.name), packages, depth + 1)
  }
}

function workspaceDependencies(manifest, packages) {
  const names = new Set()
  for (const dependencies of [manifest.dependencies, manifest.optionalDependencies, manifest.peerDependencies]) {
    if (dependencies === undefined) continue
    for (const name of Object.keys(dependencies)) {
      if (packages.has(name)) names.add(name)
    }
  }
  return names
}

async function injectWorkspaceClosure() {
  const packages = new Map()
  await indexWorkspacePackages(repositoryRoot, packages)
  const rootManifest = JSON.parse(await readFile(join(repositoryRoot, 'apps', 'cli', 'package.json'), 'utf8'))
  // SSH is opt-in and no longer in the default CLI bundle. Desktop still
  // ships its remote helper, including its declared production peer closure.
  const queue = [...workspaceDependencies(rootManifest, packages), '@deepseek-ai/dsh-ssh']
  const injected = new Set()
  while (queue.length > 0) {
    const name = queue.shift()
    if (name === undefined || injected.has(name)) continue
    const project = packages.get(name)
    if (project === undefined) continue
    injected.add(name)
    for (const dependency of workspaceDependencies(project.manifest, packages)) queue.push(dependency)
    const destination = join(harnessRoot, 'node_modules', ...name.split('/'))
    await rm(destination, { recursive: true, force: true })
    await cp(project.directory, destination, {
      recursive: true,
      dereference: true,
      filter: path => !relative(project.directory, path).split(sep).includes('node_modules'),
    })
  }
  console.log(`prepare-windows-runtime: injected ${injected.size} workspace packages`)
  const removed = await removeExtraneousWorkspaceLinks(join(harnessRoot, 'node_modules'), packages.keys(), injected)
  console.log(`prepare-windows-runtime: unlinked ${removed} non-production workspace links`)
}

async function injectVendoredDependencies() {
  const vendorRoot = join(repositoryRoot, 'vendor')
  for (const entry of await readdir(vendorRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const source = join(vendorRoot, entry.name)
    const manifestPath = join(source, 'package.json')
    if (!existsSync(manifestPath)) continue
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    if (typeof manifest.name !== 'string' || !manifest.name.startsWith('@deepseek-ai/')) continue
    const destination = join(harnessRoot, 'node_modules', ...manifest.name.split('/'))
    await rm(destination, { recursive: true, force: true })
    await cp(source, destination, {
      recursive: true,
      dereference: true,
      filter: path => !relative(source, path).split(sep).includes('node_modules'),
    })
  }
}

async function pruneForeignNativePackages() {
  const packageGroups = [
    { directory: join(harnessRoot, 'node_modules', '@koromix'), keep: new Set([`koffi-win32-${arch}`]) },
    { directory: join(harnessRoot, 'node_modules', '@img'), keep: new Set(['colour', `sharp-libvips-win32-${arch}`, `sharp-win32-${arch}`]) },
  ]
  for (const group of packageGroups) {
    if (!existsSync(group.directory)) continue
    for (const entry of await readdir(group.directory, { withFileTypes: true })) {
      if (entry.isDirectory() && !group.keep.has(entry.name)) {
        await rm(join(group.directory, entry.name), { recursive: true, force: true })
      }
    }
  }
  const nodeModules = join(harnessRoot, 'node_modules')
  for (const entry of await readdir(nodeModules, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('node-addon-require-builtin-') && entry.name !== `node-addon-require-builtin-win32-${arch}-msvc`) {
      await rm(join(nodeModules, entry.name), { recursive: true, force: true })
    }
  }
  const nodePtyPrebuilds = join(nodeModules, 'node-pty', 'prebuilds')
  if (existsSync(nodePtyPrebuilds)) {
    for (const entry of await readdir(nodePtyPrebuilds, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== target) {
        await rm(join(nodePtyPrebuilds, entry.name), { recursive: true, force: true })
      }
    }
  }
}

// These files are useful in a source checkout but add thousands of files for
// Defender to inspect during NSIS extraction.  Keep package.json, compiled
// output, type declarations and every non-document asset: the final Windows
// smoke starts the real Harness and installs every bundled plugin after this
// pruning step.
const REMOVABLE_PACKAGE_DIRECTORIES = new Set(['.github', 'coverage', 'test', 'tests', '__tests__'])
const REMOVABLE_DOCUMENTATION = /^(?:CHANGELOG|HISTORY|README)(?:\..*)?$/i

function packageSupportsWindowsTarget(manifest) {
  const allows = (values, target) => {
    if (!Array.isArray(values)) return true
    const positive = values.filter(value => typeof value === 'string' && !value.startsWith('!'))
    const negative = values.filter(value => typeof value === 'string' && value.startsWith('!')).map(value => value.slice(1))
    return !negative.includes(target) && (positive.length === 0 || positive.includes(target))
  }
  return allows(manifest.os, 'win32') && allows(manifest.cpu, arch)
}

async function prunePackageContents(directory, packageName, counters, selectedOfficePackage) {
  const isInBoxPackage = packageName.startsWith('@deepseek-ai/')
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') {
        await pruneNodeModules(path, counters, selectedOfficePackage)
      } else if (REMOVABLE_PACKAGE_DIRECTORIES.has(entry.name) || (isInBoxPackage && entry.name === 'src')) {
        await rm(path, { recursive: true, force: true })
        counters.directories += 1
      } else {
        await prunePackageContents(path, packageName, counters, selectedOfficePackage)
      }
    } else if (entry.isFile() && (entry.name.endsWith('.map') || REMOVABLE_DOCUMENTATION.test(entry.name))) {
      await rm(path, { force: true })
      counters.files += 1
    }
  }
}

async function pruneNodeModules(directory, counters, selectedOfficePackage) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(directory, entry.name)
    const manifestPath = join(candidate, 'package.json')
    if (!existsSync(manifestPath)) {
      // Scoped package containers (for example @deepseek-ai) are not package
      // roots themselves; walk them to find their children.
      await pruneNodeModules(candidate, counters, selectedOfficePackage)
      continue
    }
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    if (typeof manifest.name === 'string' && manifest.name.startsWith('@deepseek-ai/libreoffice-kit-')
      && manifest.name !== selectedOfficePackage) {
      await rm(candidate, { recursive: true, force: true })
      counters.foreignPackages += 1
      continue
    }
    if (!packageSupportsWindowsTarget(manifest)) {
      await rm(candidate, { recursive: true, force: true })
      counters.foreignPackages += 1
      continue
    }
    // Preserve all engine assets, licenses, and notices as published by the kit.
    if (manifest.name === selectedOfficePackage) continue
    await prunePackageContents(candidate, typeof manifest.name === 'string' ? manifest.name : entry.name, counters, selectedOfficePackage)
  }
}

/** Remove source-only material and manifest-declared non-Windows packages from the staged runtime. */
async function pruneRuntimeBloat() {
  const kit = JSON.parse(await readFile(join(harnessRoot, 'node_modules', '@deepseek-ai', 'libreoffice-kit', 'package.json'), 'utf8'))
  const selectedOfficePackage = `@deepseek-ai/libreoffice-kit-${selectOfficeEngine(kit, { platform: 'win32', arch })}`
  const counters = { directories: 0, files: 0, foreignPackages: 0 }
  await pruneNodeModules(join(harnessRoot, 'node_modules'), counters, selectedOfficePackage)
  console.log(
    `prepare-windows-runtime: pruned ${counters.directories} source/test directories, ${counters.files} docs/maps, `
    + `and ${counters.foreignPackages} non-Windows package payloads; retained ${selectedOfficePackage}`,
  )
  return selectedOfficePackage
}

async function stagePackageManager() {
  const pnpmManifest = JSON.parse(await readFile(pnpmManifestPath, 'utf8'))
  if (pnpmManifest.version !== pnpmVersion) {
    throw new Error(`prepare-windows-runtime: expected pnpm ${pnpmVersion}, received ${String(pnpmManifest.version)}`)
  }
  const source = dirname(pnpmManifestPath)
  const destination = join(runtimeRoot, 'node_modules', 'pnpm')
  await cp(source, destination, {
    recursive: true,
    dereference: true,
    filter: path => !relative(source, path).split(sep).includes('node_modules'),
  })
  await writeFile(pnpmCommand, '@echo off\r\n"%~dp0node.exe" "%~dp0node_modules\\pnpm\\bin\\pnpm.mjs" %*\r\n')
}

async function smokeHarness() {
  const entry = join(harnessRoot, 'lib', 'bin.js')
  const smokeHome = join(outputRoot, 'smoke-home')
  try {
    await new Promise((resolvePromise, reject) => {
      const child = spawn(nodeExecutable, [entry, 'web', '--host', '127.0.0.1', '--port', '0', '--no-open'], {
        cwd: harnessRoot,
        env: {
          ...process.env,
          DSH_HOME: smokeHome,
          DSH_PNPM_BIN: stagedPnpmEntry,
          PATH: `${runtimeRoot};${process.env.PATH ?? ''}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
      let output = ''
      let ready = false
      let failure
      const accept = (chunk) => {
        output += chunk.toString('utf8')
        if (!ready && /^dsh web: http:\/\/127\.0\.0\.1:\d+(?:\/[^\r\n]*)?\r?$/mu.test(output)) {
          ready = true
          child.kill()
        }
      }
      child.stdout.on('data', accept)
      child.stderr.on('data', accept)
      child.once('error', (error) => {
        failure = error
      })
      child.once('close', (code, signal) => {
        clearTimeout(timeout)
        if (ready) resolvePromise()
        else reject(failure ?? new Error(`prepare-windows-runtime: Harness smoke exited before readiness (${String(code)}, ${String(signal)}): ${output.slice(-4000)}`))
      })
      const timeout = setTimeout(() => {
        failure = new Error(`prepare-windows-runtime: Harness smoke timed out: ${output.slice(-4000)}`)
        child.kill()
      }, 45_000)
    })
  } finally {
    await rm(smokeHome, { recursive: true, force: true })
  }
}

async function smokeBundledPlugins() {
  await preparePrebuiltProfile({
    destination: prebuilt,
    harnessRoot, node: nodeExecutable, pnpm: stagedPnpmEntry,
    resources: join(desktopRoot, 'bundled-plugins'),
    target, nodeVersion, pnpmVersion, run,
  })
  await createPackagedArchive(prebuilt, prebuiltArchive, 'prebuilt-profile.tar')
  await rm(prebuilt, { recursive: true, force: true })
}

async function verifyRuntime(selectedOfficePackage) {
  const entry = join(harnessRoot, 'lib', 'bin.js')
  if (!existsSync(entry)) throw new Error(`prepare-windows-runtime: missing ${entry}`)
  const require = createRequire(entry)
  for (const packagePath of [
    `@koromix/koffi-win32-${arch}`,
    `@img/sharp-win32-${arch}/sharp.node`,
    `node-addon-require-builtin-win32-${arch}-msvc`,
    '@deepseek-ai/dsh-scope',
    '@deepseek-ai/dsh-ptc-runtime-node/process',
    '@deepseek-ai/dsh-app-boot/worker/profile-resolution-bootstrap',
    '@deepseek-ai/dsh-ssh/helper',
    '@deepseek-ai/dsh-subprocess-local/runner',
    '@deepseek-ai/dsh-web-frontend/dist/index.html',
  ]) require.resolve(packagePath)
  const persistentNodeEntry = join(dirname(require.resolve('@deepseek-ai/dsh-ptc-runtime-node/process')), 'persistent-process.js')
  if (!existsSync(persistentNodeEntry)) throw new Error('desktop package runtime is missing the persistent Node PTC bootstrap')
  for (const path of [nodeExecutable, pnpmCommand, stagedPnpmEntry]) {
    if (!existsSync(path)) throw new Error(`prepare-windows-runtime: missing ${path}`)
  }
  const remainingLink = await firstSymlink(outputRoot)
  if (remainingLink !== undefined) throw new Error(`prepare-windows-runtime: retained symlink ${remainingLink}`)
  for (const secretName of ['.env', 'auth.json']) {
    if (existsSync(join(harnessRoot, secretName))) throw new Error(`prepare-windows-runtime: contains forbidden ${secretName}`)
  }
  await officePackageDirectories(harnessRoot, { platform: 'win32', arch })
  const verifiedOfficePackage = await verifyBundledOfficeIdentity(harnessRoot, {
    release: target, platform: 'win32', arch,
  }, join(repositoryRoot, '.artifacts', 'workspace-runtime', `workspace-runtime-win32-${arch}.json`))
  if (verifiedOfficePackage !== selectedOfficePackage) throw new Error('prepare-windows-runtime: selected Office engine changed')
  const engine = join(harnessRoot, 'node_modules', ...selectedOfficePackage.split('/'))
  if (!existsSync(join(engine, 'prebuilds.json'))) {
    throw new Error(`prepare-windows-runtime: missing ${selectedOfficePackage}/prebuilds.json`)
  }
  const officeCli = join(harnessRoot, 'node_modules', '@deepseek-ai', 'libreoffice-kit', 'lib', 'cli.js')
  const officeOutput = join(outputRoot, '.office-smoke.pdf')
  const officeInput = join(repositoryRoot, 'packages', 'bundle', 'web-app', 'tests', 'fixtures', 'document-conversion.docx')
  if (!existsSync(officeCli)) throw new Error(`prepare-windows-runtime: missing ${officeCli}`)
  try {
    await run(nodeExecutable, [officeCli, 'convert', '--input', officeInput, '--output', officeOutput], {
      env: { ...process.env, PATH: '' },
    })
    const pdf = await readFile(officeOutput)
    if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-')) || !pdf.subarray(-1024).toString().trimEnd().endsWith('%%EOF')) {
      throw new Error('prepare-windows-runtime: Office CLI produced an invalid PDF')
    }
  } finally {
    await rm(officeOutput, { force: true })
  }
  await run(nodeExecutable, ['--version'])
  await run(nodeExecutable, [stagedPnpmEntry, '--version'])
  await smokeBundledPlugins()
  await smokeHarness()
  const manifest = JSON.parse(await readFile(join(harnessRoot, 'package.json'), 'utf8'))
  await writeFile(join(outputRoot, '.desktop-runtime-v4'), `${manifest.name}@${manifest.version}\ntarget=${target}\nnode@${nodeVersion}\npnpm@${pnpmVersion}\n`)
  console.log(`prepare-windows-runtime: verified ${manifest.name}@${manifest.version} with Node ${nodeVersion} and pnpm ${pnpmVersion}`)
}

if (outputRoot === repositoryRoot || repositoryRoot.startsWith(outputRoot + sep)) {
  throw new Error(`prepare-windows-runtime: refusing to clear unsafe path ${outputRoot}`)
}
await rm(outputRoot, { recursive: true, force: true })
await mkdir(outputRoot, { recursive: true })
await prepareWindowsInstallerTools({ repositoryRoot, arch })
await preservePnpmWorkspaceState(repositoryRoot, () => run(process.execPath, [
  pnpmEntry,
  '--filter',
  '@deepseek-ai/dsh',
  'deploy',
  '--prod',
  '--config.allow-unused-patches=true',
  '--legacy',
  '--config.node-linker=hoisted',
  '--config.auto-install-peers=false',
  '--config.link-workspace-packages=true',
  harnessRoot,
]))
await injectWorkspaceClosure()
await materializeLinks()
await injectVendoredDependencies()
await pruneForeignNativePackages()
const officeEngine = await pruneRuntimeBloat()
const pruned = await pruneDesktopRuntime(join(harnessRoot, 'node_modules'), {
  platform: 'win32', arch,
}, officeEngine)
console.log(`prepare-windows-runtime: pruned ${pruned.packages} additional foreign packages, ${pruned.directories} directories, and ${pruned.files} files`)
await stageNodeRuntime()
await stagePackageManager()
verifyPreinstalledBrowserProviders(harnessRoot)
verifyPreinstalledComputerUse(harnessRoot)
{
  const provider = join(harnessRoot, 'node_modules', '@deepseek-ai', 'dsh-cua-windows')
  if (!existsSync(join(provider, 'package.json'))) throw new Error('Missing Windows CUA provider')
  const bin = join(provider, 'native', 'bin')
  const helperTarget = `win-${arch}`
  const source = join(repositoryRoot, 'packages', 'computer-use', 'cua-windows', 'native', 'bin', helperTarget)
  const helper = await readFile(join(source, 'dsh-cua-windows.exe'))
  if (!matchingArchitecture(helper, { platform: 'win32', arch })) {
    throw new Error(`Expected Windows ${arch} CUA helper`)
  }
  await rm(bin, { recursive: true, force: true })
  await cp(source, join(bin, helperTarget), { recursive: true })
}
await verifyRuntime(officeEngine)
