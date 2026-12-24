/** Offline x64 rollback. Keep this module self-contained so the compiled file can run outside Electron. */
import { createHash } from 'node:crypto'
import * as nodeFs from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// Electron's virtual filesystem would expand app.asar instead of preserving its bytes.
const fs = process.versions.electron ? createRequire(import.meta.url)('original-fs') as typeof nodeFs : nodeFs
const { copyFile, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, writeFile } = fs.promises
const executableName = 'Open DeepSeek Harness Desktop.exe'
const backupRoot = 'windows-x64-backups'
const mode = 0o700
const privateFile = { mode: 0o600, flag: 'wx' }

export interface WindowsMigrationReceipt {
  /** Directory containing the copy, instructions and standalone recovery module. */
  readonly directory: string
  /** Pin this value outside the backup before opening the installer. */
  readonly checksum: string
}

function requireCondition(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(`Windows x64 recovery: ${message}`)
}

function paths(home: string, executable: string) {
  const application = dirname(executable)
  for (const path of [home, executable]) {
    requireCondition(isAbsolute(path) && path !== parse(path).root && resolve(path) === path && !path.startsWith('\\\\'), 'invalid path')
  }
  requireCondition(basename(executable) === executableName && application !== parse(application).root, 'unexpected executable')
  const a = application.toLowerCase() + sep
  const b = home.toLowerCase() + sep
  requireCondition(!a.startsWith(b) && !b.startsWith(a), 'application and data paths overlap')
  return { application, dependencies: join(home, 'profiles', 'web', 'node_modules'), parent: join(home, backupRoot) }
}

async function directory(path: string): Promise<void> {
  for (let cursor = path; ; cursor = dirname(cursor)) {
    const stat = await lstat(cursor)
    requireCondition(stat.isDirectory() && !stat.isSymbolicLink(), 'linked or invalid directory')
    if (cursor === dirname(cursor)) break
  }
  requireCondition((await realpath(path)).toLowerCase() === path.toLowerCase(), 'redirected directory')
}

async function missing(path: string): Promise<void> {
  try {
    await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
  throw new Error('Windows x64 recovery: move the existing target aside first')
}

async function fileHash(path: string): Promise<string> {
  requireCondition((await lstat(path)).isFile(), 'linked or invalid file')
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

// Include empty directories and exact names. Walk actual entries only, never a list of paths from a receipt.
async function tree(source: string, target?: string): Promise<string> {
  const hash = createHash('sha256')
  async function visit(path: string): Promise<void> {
    const entry = await lstat(path)
    const name = relative(source, path)
    requireCondition(!entry.isSymbolicLink(), 'linked entry')
    if (entry.isDirectory()) {
      hash.update(JSON.stringify(['dir', name]))
      if (target && name) await mkdir(join(target, name), { mode })
      for (const child of (await readdir(path)).sort()) await visit(join(path, child))
      return
    }
    requireCondition(entry.isFile() && name, 'invalid entry')
    if (target) await copyFile(path, join(target, name), fs.constants.COPYFILE_EXCL)
    hash.update(JSON.stringify(['file', name, await fileHash(path)]))
  }
  await visit(source)
  return hash.digest('hex')
}

async function verifiedCopy(source: string, target: string, expected?: string): Promise<string> {
  const digest = await tree(source, target)
  requireCondition((expected === undefined || digest === expected) && digest === await tree(target), 'copy verification failed')
  return digest
}

async function checkX64(executable: string): Promise<void> {
  requireCondition((await lstat(executable)).isFile(), 'invalid installer layout')
  const file = await open(executable, 'r')
  try {
    const dos = Buffer.alloc(64)
    const header = Buffer.alloc(6)
    requireCondition((await file.read(dos, 0, 64, 0)).bytesRead === 64 && dos.readUInt16LE() === 0x5a4d
      && (await file.read(header, 0, 6, dos.readUInt32LE(60))).bytesRead === 6
      && header.readUInt32LE() === 0x4550 && header.readUInt16LE(4) === 0x8664, 'expected an x64 application')
  } finally {
    await file.close()
  }
}

/**
 * Copy only the installed application and the active Profile's dependencies before manual migration.
 * @param home Active Harness data directory.
 * @param executable Current packaged executable.
 * @param version Current application version.
 * @returns A receipt to retain independently of the backup.
 */
export async function createWindowsMigrationBackup(home: string, executable: string, version: string): Promise<WindowsMigrationReceipt> {
  const { application, dependencies, parent } = paths(home, executable)
  await directory(application)
  await directory(dependencies)
  await checkX64(executable)
  requireCondition((await lstat(join(application, 'Uninstall ' + executableName))).isFile(), 'installed application required')
  await mkdir(parent, { mode }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  })
  await directory(parent)
  const staging = await mkdtemp(join(parent, '.incomplete-'))
  const destination = join(parent, 'x64-' + basename(staging).slice('.incomplete-'.length))
  try {
    const app = join(staging, 'application')
    const modules = join(staging, 'dependencies')
    await mkdir(app, { mode })
    await mkdir(modules, { mode })
    const appHash = await verifiedCopy(application, app)
    const dependenciesHash = await verifiedCopy(dependencies, modules)
    // A plugin install could have changed files that were already copied.
    requireCondition(await tree(dependencies) === dependenciesHash, 'profile changed during backup')
    await checkX64(join(app, executableName))
    await directory(join(app, 'resources', 'harness'))
    requireCondition((await lstat(join(app, 'resources', 'app.asar'))).isFile(), 'incomplete application')
    // Read our own module through Electron's ASAR-aware fs, not original-fs.
    const entry = fileURLToPath(import.meta.url)
    const script = entry.endsWith('.ts') ? 'restore.mts' : 'restore.mjs'
    await writeFile(join(staging, script), await nodeFs.promises.readFile(entry), privateFile)
    const content = JSON.stringify({
      format: 1, home, executable, version, appHash, dependenciesHash,
      script, scriptHash: await fileHash(join(staging, script)),
    }) + '\n'
    await writeFile(join(staging, 'receipt.json'), content, privateFile)
    const checksum = createHash('sha256').update(content).digest('hex')
    requireCondition(await fileHash(join(staging, 'receipt.json')) === checksum, 'receipt verification failed')
    await writeFile(join(staging, 'README.txt'), [
      'Windows x64 recovery / Windows x64 恢复',
      'Quit Desktop and all related processes. Keep a separate copy of all new work.',
      '退出桌面端和相关进程，单独备份新增数据。核对独立保存的回执和脚本校验值。',
      'Check receipt.json and the recovery script against the independently saved checksum before running.',
      'Move the current installation and profiles/web/node_modules aside. Do not delete either directory.',
      '将当前应用目录及 profiles/web/node_modules 移至其他位置保留，不要删除。',
      'Use trusted Node.js 24 here. 在本目录用可信 Node.js 24 执行以下命令。',
      `node ${script} --restore ${checksum}`,
      'If recovery fails, leave both backups intact. Move any partially restored directories aside before retrying.',
      '恢复失败请保留全部备份，重试前先移开部分恢复的目录。',
      'Only app files and dependencies are restored. User settings, conversations and Windows registration are untouched.',
      '仅恢复应用文件及依赖，不改动用户设置、会话或 Windows 注册信息。',
    ].join('\r\n'), privateFile)
    await missing(destination)
    await rename(staging, destination)
    return { directory: destination, checksum }
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
}

async function readReceipt(receipt: WindowsMigrationReceipt) {
  await directory(receipt.directory)
  const file = join(receipt.directory, 'receipt.json')
  const info = await lstat(file)
  requireCondition(info.isFile() && info.size <= 64 * 1024, 'invalid receipt')
  const bytes = await readFile(file)
  requireCondition(createHash('sha256').update(bytes).digest('hex') === receipt.checksum, 'receipt checksum mismatch')
  const data = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>
  requireCondition(data.format === 1 && typeof data.home === 'string' && typeof data.executable === 'string'
    && typeof data.appHash === 'string' && typeof data.dependenciesHash === 'string', 'invalid receipt')
  requireCondition((data.script === 'restore.mts' || data.script === 'restore.mjs')
    && await fileHash(join(receipt.directory, data.script)) === data.scriptHash, 'recovery module mismatch')
  return { home: data.home, executable: data.executable, appHash: data.appHash, dependenciesHash: data.dependenciesHash }
}

/**
 * Restore offline only after the operator has moved both old targets aside. Never merge with a live directory.
 * @param home Original data directory.
 * @param executable Original executable location.
 * @param receipt Backup path and independently retained checksum.
 */
export async function restoreWindowsMigrationBackup(home: string, executable: string, receipt: WindowsMigrationReceipt): Promise<void> {
  const { application, dependencies, parent } = paths(home, executable)
  requireCondition(dirname(receipt.directory) === parent && /^x64-[a-zA-Z0-9]+$/u.test(basename(receipt.directory)), 'unexpected backup path')
  const data = await readReceipt(receipt)
  requireCondition(data.home === home && data.executable === executable, 'backup identity mismatch')
  await directory(dirname(application))
  await directory(dirname(dependencies))
  await missing(application)
  await missing(dependencies)
  const app = await mkdtemp(join(dirname(application), '.recover-x64-'))
  let modules: string | undefined
  try {
    modules = await mkdtemp(join(dirname(dependencies), '.recover-x64-'))
    await verifiedCopy(join(receipt.directory, 'application'), app, data.appHash)
    await verifiedCopy(join(receipt.directory, 'dependencies'), modules, data.dependenciesHash)
    await checkX64(join(app, executableName))
    await missing(application)
    await missing(dependencies)
    // Publish the executable last. Never remove a published directory on error.
    await rename(modules, dependencies)
    modules = undefined
    await missing(application)
    await rename(app, application)
  } catch (error) {
    await rm(app, { recursive: true, force: true })
    if (modules) await rm(modules, { recursive: true, force: true })
    throw error
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url) && !process.versions.electron) {
  const directory = dirname(process.argv[1])
  const checksum = process.argv[3]
  requireCondition(process.platform === 'win32' && process.argv[2] === '--restore' && checksum, 'explicit Windows recovery required')
  const receipt = { directory, checksum }
  const { home, executable } = await readReceipt(receipt)
  await restoreWindowsMigrationBackup(home, executable, receipt)
}
