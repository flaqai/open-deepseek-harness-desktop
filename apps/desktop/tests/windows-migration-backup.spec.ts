/** No installer or recovery CLI is launched. All paths are private fixtures. */
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished } from 'vitest'
import { createWindowsMigrationBackup, restoreWindowsMigrationBackup } from '../src/windows-migration-backup.ts'

async function fixture() {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'dsh-windows-backup-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const application = join(root, 'x64 应用')
  const executable = join(application, 'Open DeepSeek Harness Desktop.exe')
  const home = join(root, 'user')
  const profile = join(home, 'profiles', 'web')
  const modules = join(profile, 'node_modules')
  const pe = Buffer.alloc(128)
  pe.writeUInt16LE(0x5a4d)
  pe.writeUInt32LE(64, 60)
  pe.writeUInt32LE(0x4550, 64)
  pe.writeUInt16LE(0x8664, 68)
  await mkdir(join(application, 'resources', 'harness'), { recursive: true })
  await mkdir(join(modules, 'fixture'), { recursive: true })
  await writeFile(executable, pe)
  await writeFile(join(application, 'Uninstall Open DeepSeek Harness Desktop.exe'), 'uninstaller')
  await writeFile(join(application, 'resources', 'app.asar'), 'archive')
  await writeFile(join(modules, 'fixture', 'native.node'), 'x64 native')
  await writeFile(join(profile, 'package.json'), 'initial')
  const create = () => createWindowsMigrationBackup(home, executable, '0.4.0-alpha.1')
  async function moveAside() {
    await rename(application, join(root, 'keep-app'))
    await rename(modules, join(root, 'keep-dependencies'))
  }
  return { root, application, executable, home, modules, profile, pe, create, moveAside }
}

it('restores both verified directories offline and preserves later user data and the backup', async () => {
  const f = await fixture()
  const receipt = await f.create()
  expect(receipt.checksum).toMatch(/^[0-9a-f]{64}$/u)
  expect(await readFile(join(receipt.directory, 'README.txt'), 'utf8')).toContain('--restore ' + receipt.checksum)
  expect(await readdir(receipt.directory)).toContain('restore.mts')
  await f.moveAside()
  await writeFile(join(f.profile, 'package.json'), 'new plugin choices')
  await writeFile(join(f.home, 'session'), 'new conversation')
  await restoreWindowsMigrationBackup(f.home, f.executable, receipt)
  expect(await readFile(f.executable)).toEqual(f.pe)
  expect(await readFile(join(f.application, 'resources', 'app.asar'), 'utf8')).toBe('archive')
  expect(await readdir(join(f.application, 'resources', 'harness'))).toEqual([])
  expect(await readFile(join(f.modules, 'fixture', 'native.node'), 'utf8')).toBe('x64 native')
  expect(await readFile(join(f.home, 'session'), 'utf8')).toBe('new conversation')
  expect(await readFile(join(f.profile, 'package.json'), 'utf8')).toBe('new plugin choices')
  expect(await readdir(receipt.directory)).toContain('receipt.json')
  await expect(restoreWindowsMigrationBackup(f.home, f.executable, receipt)).rejects.toThrow('move')
})

it.each(['application', 'dependencies'])('refuses to overwrite even one occupied target (%s)', async (target) => {
  const f = await fixture()
  const receipt = await f.create()
  await f.moveAside()
  const occupied = target === 'application' ? f.application : f.modules
  await mkdir(occupied)
  await writeFile(join(occupied, 'added'), 'new')
  await expect(restoreWindowsMigrationBackup(f.home, f.executable, receipt)).rejects.toThrow('move')
  expect(await readFile(join(occupied, 'added'), 'utf8')).toBe('new')
  await expect(readdir(target === 'application' ? f.modules : f.application)).rejects.toMatchObject({ code: 'ENOENT' })
})

it.each(['receipt.json', 'restore.mts', 'application/resources/app.asar', 'dependencies/extra'])(
  'publishes neither directory after backup mutation (%s)', async (target) => {
    const f = await fixture()
    const receipt = await f.create()
    await f.moveAside()
    await writeFile(join(receipt.directory, target), 'modified')
    await expect(restoreWindowsMigrationBackup(f.home, f.executable, receipt)).rejects.toThrow()
    await expect(readdir(f.application)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readdir(f.modules)).rejects.toMatchObject({ code: 'ENOENT' })
  },
)

it('rejects ARM executables and overlapping or linked locations', async () => {
  const f = await fixture()
  await expect(createWindowsMigrationBackup(join(f.application, 'appdata'), f.executable, 'x')).rejects.toThrow('overlap')
  const linked = join(f.root, 'linked')
  await symlink(f.home, linked, 'junction')
  await expect(createWindowsMigrationBackup(linked, f.executable, 'x')).rejects.toThrow('linked')
  f.pe.writeUInt16LE(0xaa64, 68)
  await writeFile(f.executable, f.pe)
  await expect(f.create()).rejects.toThrow('x64 application')
})

it('rejects nested junctions without following them or publishing a partial backup', async () => {
  const f = await fixture()
  await symlink(f.application, join(f.modules, 'redirect'), 'junction')
  await expect(f.create()).rejects.toThrow('linked')
  expect(await readdir(join(f.home, 'windows-x64-backups'))).toEqual([])
  expect(await readFile(f.executable)).toEqual(f.pe)
})

it('rejects a linked backup payload even when it points to identical data', async () => {
  const f = await fixture()
  const receipt = await f.create()
  await f.moveAside()
  await rename(join(receipt.directory, 'dependencies'), join(f.root, 'copy'))
  await symlink(join(f.root, 'copy'), join(receipt.directory, 'dependencies'), 'junction')
  await expect(restoreWindowsMigrationBackup(f.home, f.executable, receipt)).rejects.toThrow('linked')
  await expect(readdir(f.application)).rejects.toMatchObject({ code: 'ENOENT' })
})
