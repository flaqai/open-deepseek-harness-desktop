import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COMMUNITY_PROFILE_IDENTITY_FILE,
  desktopDataHomeSetup,
  desktopDataHomesOverlap,
  copyCommunityDesktopData,
  ensureCommunityProfileIdentity,
  hasDesktopData,
  hasImportableDesktopData,
  importOfficialDesktopData,
  inspectDesktopDataHomeStatus,
  IMPORTED_ONBOARDING_RESET_VERSION,
  PORTABLE_PLUGIN_RESTORE_VERSION,
  readDesktopDataHomeSetup,
  resetImportedDesktopOnboarding,
  resolveDesktopApplicationDataRoot,
  resolveDesktopDataHomeSwitch,
  resolveDesktopDataHomeRecoverySelection,
  resolveDesktopDataHomeSource,
  resolveCommunityDataHomeSource,
  resolveUnidentifiedCommunityDataHomeSource,
  resolveEmptyDesktopDataHome,
  resolveRecordedDesktopDataHome,
  resolveDesktopDataHomeLayout,
  shouldPreserveLegacyCopiedProfile,
  writeDesktopDataHomeSetup,
} from '../src/desktop-data-home.ts'

const roots: string[] = []

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'dsh-desktop-data-home-'))
  roots.push(root)
  return root
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

describe('desktop data home', () => {
  it('allows an absolute application-data override only for isolated development launches', () => {
    expect(resolveDesktopApplicationDataRoot('/app-data', false, {
      DSH_DESKTOP_DEV_APP_DATA: '/tmp/isolated-desktop-data',
    })).toBe('/tmp/isolated-desktop-data')
    expect(resolveDesktopApplicationDataRoot('/app-data', true, {
      DSH_DESKTOP_DEV_APP_DATA: '/tmp/isolated-desktop-data',
    })).toBe('/app-data')
    expect(() => resolveDesktopApplicationDataRoot('/app-data', false, {
      DSH_DESKTOP_DEV_APP_DATA: 'relative/path',
    })).toThrow('must be an absolute path')
  })

  it('resolves a community root to its data home, including Chinese paths and external setup pointers', async () => {
    const root = await fixture()
    const desktop = join(root, '社区 桌面')
    const nested = join(desktop, 'dsh-home')
    await mkdir(nested, { recursive: true })
    await writeFile(join(nested, 'settings.yaml'), 'settings: {}')
    expect(await resolveCommunityDataHomeSource(desktop)).toBeUndefined()
    expect(await resolveCommunityDataHomeSource(nested)).toBeUndefined()
    await ensureCommunityProfileIdentity(nested)
    expect((await resolveCommunityDataHomeSource(desktop))?.path).toBe(nested)
    expect((await resolveCommunityDataHomeSource(nested))?.path).toBe(nested)
    const external = join(root, '自定义 数据')
    await mkdir(external)
    await writeFile(join(external, '.credentials.yaml'), '{}')
    await writeDesktopDataHomeSetup(join(desktop, 'data-home-setup.json'), desktopDataHomeSetup('created', external))
    expect((await resolveCommunityDataHomeSource(desktop))?.path).toBe(external)
    expect((await resolveCommunityDataHomeSource(desktop))?.entries).not.toContain('data-home-setup.json')
  })

  it('rejects malformed or missing recorded community homes instead of choosing a stale nested home', async () => {
    const root = await fixture()
    await mkdir(join(root, 'dsh-home'))
    await writeFile(join(root, 'dsh-home/settings.yaml'), '{}')
    const marker = join(root, 'data-home-setup.json')
    await writeFile(marker, '{')
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
    expect(await resolveUnidentifiedCommunityDataHomeSource(root)).toBeUndefined()
    await writeDesktopDataHomeSetup(marker, desktopDataHomeSetup('created', join(root, 'missing')))
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
    await writeDesktopDataHomeSetup(marker, desktopDataHomeSetup('created', 'relative-path'))
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
  })

  it('rejects generic DSH and foreign desktop homes without a valid community identity', async () => {
    const root = await fixture()
    await writeFile(join(root, 'settings.yaml'), '{}')
    expect((await resolveUnidentifiedCommunityDataHomeSource(root))?.path).toBe(root)
    await writeFile(join(root, COMMUNITY_PROFILE_IDENTITY_FILE), 'null\n')
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
    expect(await resolveUnidentifiedCommunityDataHomeSource(root)).toBeUndefined()
    await writeFile(join(root, COMMUNITY_PROFILE_IDENTITY_FILE), JSON.stringify({
      schema: 'another-community/desktop-profile/v1',
      instanceId: 'a6d0c6b4-95e8-4a90-b2a5-a31bbc27d781',
    }))
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
    expect(await resolveUnidentifiedCommunityDataHomeSource(root)).toBeUndefined()
    await ensureCommunityProfileIdentity(root)
    expect((await resolveCommunityDataHomeSource(root))?.path).toBe(root)
    expect(await resolveUnidentifiedCommunityDataHomeSource(root)).toBeUndefined()
  })

  it('offers an unidentified nested legacy home only when no authoritative record exists', async () => {
    const root = await fixture()
    const nested = join(root, 'dsh-home')
    await mkdir(join(nested, 'profiles', 'web'), { recursive: true })
    await writeFile(join(nested, 'profiles', 'web', 'package.json'), '{}')
    expect((await resolveUnidentifiedCommunityDataHomeSource(root))?.path).toBe(nested)
    await writeFile(join(root, 'data-home-setup.json'), '{broken')
    expect(await resolveUnidentifiedCommunityDataHomeSource(root)).toBeUndefined()
  })

  it('does not treat desktop logs, caches or an empty folder as reusable community data', async () => {
    const root = await fixture()
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
    await mkdir(join(root, 'logs'))
    await writeFile(join(root, 'logs/harness.log'), 'example')
    expect(await resolveCommunityDataHomeSource(root)).toBeUndefined()
  })
  it('separates packaged and development data under the repository name', () => {
    const packaged = resolveDesktopDataHomeLayout('/app-data', '/home/user', true, {})
    const development = resolveDesktopDataHomeLayout('/app-data', '/home/user', false, {})
    expect(packaged.desktopRoot).toBe(join('/app-data', 'open-deepseek-harness-desktop'))
    expect(packaged.communityDesktopRoot).toBe(join('/app-data', 'open-deepseek-harness-desktop', 'development'))
    expect(packaged.dshHome).toBe(join(packaged.desktopRoot, 'dsh-home'))
    expect(packaged.sessionData).toBe(join(packaged.desktopRoot, 'session-data'))
    expect(development.desktopRoot).toBe(join('/app-data', 'open-deepseek-harness-desktop', 'development'))
    expect(development.communityDesktopRoot).toBe(join('/app-data', 'open-deepseek-harness-desktop'))
    expect(development.dshHome).toBe(join(development.desktopRoot, 'dsh-home'))
    expect(packaged.officialDshHome).toBe(join('/home/user', '.dsh'))
  })

  it('keeps an explicit DSH_HOME authoritative and expands a home prefix', () => {
    const layout = resolveDesktopDataHomeLayout('/app-data', '/home/user', true, { DSH_HOME: '~/.custom-dsh' })
    expect(layout.dshHome).toBe(join('/home/user', '.custom-dsh'))
    expect(layout.explicitDshHome).toBe(true)
    expect(layout.desktopRoot).toBe(join('/app-data', 'open-deepseek-harness-desktop'))
  })

  it.each([importOfficialDesktopData, copyCommunityDesktopData])('preserves v1 attachment bytes during %s', async (copy) => {
    const root = await fixture()
    const source = join(root, 'old')
    const target = join(root, 'new')
    const store = join('attachments', 'v1', 'files')
    await mkdir(join(source, store), { recursive: true })
    await mkdir(join(source, 'sessions'))
    await writeFile(join(source, 'sessions', 'one.jsonl'), '{}')
    const bytes = Buffer.from([0, 1, 255])
    await writeFile(join(source, store, '附件.bin'), bytes)
    await writeFile(join(source, 'attachments', 'cache'), 'skip')
    await symlink(join(source, 'sessions'), join(source, store, 'link'), 'junction')
    const result = await copy(source, target)
    expect(result.skippedSymlinks).toContain(join(store, 'link'))
    expect(await readFile(join(target, store, '附件.bin'))).toEqual(bytes)
    expect(await readFile(join(target, 'sessions', 'one.jsonl'), 'utf8')).toBe('{}')
    await expect(readFile(join(target, 'attachments', 'cache'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(target, store, 'link', 'one.jsonl'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await readFile(join(source, store, '附件.bin'))).toEqual(bytes)
  })

  it('does not traverse an attachment parent link', async () => {
    const root = await fixture()
    await mkdir(join(root, 'external', 'v1'), { recursive: true })
    await mkdir(join(root, 'old', 'sessions'), { recursive: true })
    await symlink(join(root, 'external'), join(root, 'old', 'attachments'), 'junction')
    const result = await importOfficialDesktopData(join(root, 'old'), join(root, 'new'))
    expect(result.skippedSymlinks).toContain('attachments')
  })

  it('keeps files written into an initially empty destination during staging', async () => {
    const root = await fixture()
    const target = join(root, 'new')
    const path = join(root, 'transfer.tgz')
    await mkdir(join(root, 'old', 'sessions'), { recursive: true })
    await mkdir(target)
    await writeFile(path, 'fixture')
    await expect(importOfficialDesktopData(join(root, 'old'), target, {
      path,
      get sha256() {
        writeFileSync(join(target, 'concurrent'), 'preserve')
        return createHash('sha256').update('fixture').digest('hex')
      },
    })).rejects.toThrow()
    expect(await readFile(join(target, 'concurrent'), 'utf8')).toBe('preserve')
  })

  it('imports supported user state without plugin runtimes, markers, or symlinks', async () => {
    const root = await fixture()
    const official = join(root, '.dsh')
    const target = join(root, 'desktop', 'dsh-home')
    await mkdir(join(official, 'sessions', 'one'), { recursive: true })
    await mkdir(join(official, 'profiles', 'web', 'node_modules'), { recursive: true })
    await mkdir(join(official, 'bundled-plugins'), { recursive: true })
    await writeFile(join(official, 'settings.yaml'), [
      '# keep this comment',
      'locale: zh',
      'ui-onboarding:',
      '  welcomeNoticeVersion: 2026-08-19.1',
      '',
    ].join('\n'))
    await writeFile(join(official, '.credentials.yaml'), 'version: "1"\n')
    await writeFile(join(official, 'sessions', 'one', 'session.jsonl'), '{}\n')
    await writeFile(join(official, 'profiles', 'web', 'package.json'), '{}\n')
    await writeFile(join(official, 'bundled-plugins', 'plugin.seeded.json'), '{}\n')
    await writeFile(join(official, '.anonymous-user-id'), 'old-id\n')
    await symlink(join(official, 'settings.yaml'), join(official, 'AGENTS.md'))

    expect(await hasImportableDesktopData(official)).toBe(true)
    const result = await importOfficialDesktopData(official, target)
    expect(result.copied).toEqual(['.credentials.yaml', 'sessions', 'settings.yaml'])
    expect(result.skippedSymlinks).toEqual(['AGENTS.md'])
    expect(result.restorablePlugins).toBe(0)
    expect(result.pluginRestoreIssues).toEqual([])
    const importedSettings = await readFile(join(target, 'settings.yaml'), 'utf8')
    expect(importedSettings).toContain('# keep this comment')
    expect(importedSettings).toContain('locale: zh')
    expect(importedSettings).not.toContain('ui-onboarding')
    expect(importedSettings).not.toContain('welcomeNoticeVersion')
    expect(await readFile(join(target, 'sessions', 'one', 'session.jsonl'), 'utf8')).toBe('{}\n')
    await expect(readFile(join(target, 'profiles', 'web', 'package.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(target, 'bundled-plugins', 'plugin.seeded.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(target, '.anonymous-user-id'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(JSON.parse(await readFile(join(target, 'imported-plugin-restore.v1.json'), 'utf8'))).toMatchObject({
      profile: 'web', entries: [], allowBuilds: {},
    })
    expect(await hasDesktopData(target)).toBe(true)
  })

  it('imports community data and a plugin restore plan without copying its plugin runtime', async () => {
    const root = await fixture()
    const community = join(root, 'community', 'dsh-home')
    const target = join(root, 'copied', 'dsh-home')
    await mkdir(join(community, 'profiles', 'web', 'node_modules', 'plugin'), { recursive: true })
    await mkdir(join(community, '.pnpm-store', 'v11', 'files'), { recursive: true })
    await writeFile(join(community, 'settings.yaml'), [
      'locale: zh',
      'ui-onboarding:',
      '  welcomeNoticeVersion: 2026-08-19.1',
      '',
    ].join('\n'))
    await writeFile(join(community, 'profiles', 'web', 'package.json'), JSON.stringify({
      dependencies: { plugin: '^2.0.0' },
      dsh: { profile: { bundles: ['plugin'] } },
    }))
    await writeFile(join(community, 'profiles', 'web', 'pnpm-workspace.yaml'), 'allowBuilds:\n  native: false\n')
    await writeFile(join(community, 'profiles', 'web', 'pnpm-lock.yaml'), 'lockfileVersion: 9\n')
    await writeFile(join(community, 'profiles', 'web', 'node_modules', 'plugin', 'index.js'), 'runtime')
    await writeFile(join(community, '.pnpm-store', 'v11', 'files', 'content'), 'store')

    const result = await copyCommunityDesktopData(community, target)

    const settings = await readFile(join(target, 'settings.yaml'), 'utf8')
    expect(settings).toContain('ui-onboarding')
    expect(settings).toContain('welcomeNoticeVersion')
    expect(result).toMatchObject({ restorablePlugins: 1, pluginRestoreIssues: [] })
    expect(JSON.parse(await readFile(join(target, 'imported-plugin-restore.v1.json'), 'utf8'))).toMatchObject({
      profile: 'web',
      allowBuilds: { native: false },
      entries: [{ packageName: 'plugin', declaredSpec: '^2.0.0', state: 'pending' }],
    })
    await expect(readFile(join(target, 'profiles', 'web', 'package.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(target, '.pnpm-store', 'v11', 'files', 'content'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    const setup = desktopDataHomeSetup('copied', target, community)
    expect(setup.importedOnboardingReset).toBeUndefined()
    expect(setup.portablePluginRestore).toBe(PORTABLE_PLUGIN_RESTORE_VERSION)
    expect(resolveRecordedDesktopDataHome(resolveDesktopDataHomeLayout(join(root, 'app'), root, true, {}), setup)).toBe(target)
  })

  it('preserves only legacy complete community copies without a portable restore plan', () => {
    const copied = desktopDataHomeSetup('copied', '/target', '/source')
    const { portablePluginRestore, ...legacy } = copied
    expect(portablePluginRestore).toBe(PORTABLE_PLUGIN_RESTORE_VERSION)
    expect(shouldPreserveLegacyCopiedProfile(legacy)).toBe(true)
    expect(shouldPreserveLegacyCopiedProfile(copied)).toBe(false)
    expect(shouldPreserveLegacyCopiedProfile(desktopDataHomeSetup('imported', '/target', '/source'))).toBe(false)
    expect(shouldPreserveLegacyCopiedProfile(desktopDataHomeSetup('reused', '/source', '/source'))).toBe(false)
  })

  it('refuses a non-empty destination and records setup atomically', async () => {
    const root = await fixture()
    const official = join(root, '.dsh')
    const target = join(root, 'target')
    const setupPath = join(root, 'desktop', 'data-home-setup.json')
    await mkdir(official)
    await mkdir(target)
    await writeFile(join(target, 'owned.txt'), 'keep')
    await expect(importOfficialDesktopData(official, target)).rejects.toThrow('non-empty Harness home')
    expect(await readFile(join(target, 'owned.txt'), 'utf8')).toBe('keep')

    const setup = desktopDataHomeSetup('imported', target, official)
    expect(setup.importedOnboardingReset).toBe(IMPORTED_ONBOARDING_RESET_VERSION)
    await writeDesktopDataHomeSetup(setupPath, setup)
    expect(await readDesktopDataHomeSetup(setupPath)).toEqual(setup)
    const portableCopy = desktopDataHomeSetup('copied', target, official)
    await writeDesktopDataHomeSetup(setupPath, portableCopy)
    expect(await readDesktopDataHomeSetup(setupPath)).toEqual(portableCopy)
    await writeFile(setupPath, JSON.stringify({ ...portableCopy, portablePluginRestore: 'unsupported' }))
    expect(await readDesktopDataHomeSetup(setupPath)).toBeUndefined()
    await writeFile(setupPath, '{broken')
    expect(await readDesktopDataHomeSetup(setupPath)).toBeUndefined()
  })

  it('refuses an import destination nested inside either source tree', async () => {
    const root = await fixture()
    const source = join(root, '.dsh')
    const nestedTarget = join(source, 'portable')
    const outerTarget = join(root, 'outer')
    const nestedSource = join(outerTarget, 'source')
    await mkdir(nestedTarget, { recursive: true })
    await mkdir(nestedSource, { recursive: true })

    expect(desktopDataHomesOverlap(source, nestedTarget)).toBe(true)
    expect(desktopDataHomesOverlap(nestedSource, outerTarget)).toBe(true)
    expect(desktopDataHomesOverlap(source, outerTarget)).toBe(false)
    await expect(importOfficialDesktopData(source, nestedTarget)).rejects.toThrow('must not overlap')
    await expect(importOfficialDesktopData(nestedSource, outerTarget)).rejects.toThrow('must not overlap')
  })

  it('resets a copied onboarding acknowledgement once without changing other settings', async () => {
    const root = await fixture()
    const dshHome = join(root, 'dsh-home')
    await mkdir(dshHome, { recursive: true })
    await writeFile(join(dshHome, 'settings.yaml'), [
      'locale: en',
      'ui-onboarding:',
      '  welcomeNoticeVersion: 2026-08-19.1',
      '',
    ].join('\n'))

    await expect(resetImportedDesktopOnboarding(dshHome)).resolves.toBe(true)
    const settings = await readFile(join(dshHome, 'settings.yaml'), 'utf8')
    expect(settings).toContain('locale: en')
    expect(settings).not.toContain('ui-onboarding')
    await expect(resetImportedDesktopOnboarding(dshHome)).resolves.toBe(false)
  })

  it('records direct reuse of the official home without copying it', async () => {
    const root = await fixture()
    const official = join(root, '.dsh')
    const setupPath = join(root, 'desktop', 'data-home-setup.json')
    const setup = desktopDataHomeSetup('reused', official, official)
    await writeDesktopDataHomeSetup(setupPath, setup)
    await expect(readDesktopDataHomeSetup(setupPath)).resolves.toEqual(setup)
    expect(await hasDesktopData(join(root, 'desktop', 'dsh-home'))).toBe(false)

    const layout = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, {})
    expect(resolveRecordedDesktopDataHome(layout, setup)).toBe(official)
    expect(resolveRecordedDesktopDataHome(layout, {
      ...setup,
      source: join(root, 'unexpected'),
    })).toBeUndefined()
  })

  it('recognizes direct and parent-selected DSH homes while rejecting unrelated directories', async () => {
    const root = await fixture()
    const direct = join(root, 'direct')
    const parent = join(root, 'parent')
    const unrelated = join(root, 'unrelated')
    await mkdir(join(direct, 'profiles', 'web'), { recursive: true })
    await mkdir(join(parent, '.dsh'), { recursive: true })
    await mkdir(unrelated)
    await writeFile(join(direct, 'profiles', 'web', 'package.json'), '{}\n')
    await writeFile(join(parent, '.dsh', 'settings.yaml'), 'locale: zh\n')
    await writeFile(join(unrelated, 'notes.txt'), 'not dsh\n')

    await expect(resolveDesktopDataHomeSource(direct)).resolves.toEqual({
      path: direct,
      entries: ['profiles/web/package.json'],
    })
    await expect(resolveDesktopDataHomeSource(parent)).resolves.toEqual({
      path: join(parent, '.dsh'),
      entries: ['settings.yaml'],
    })
    await expect(resolveDesktopDataHomeSource(unrelated)).resolves.toBeUndefined()
  })

  it('restores a persisted custom reused home', async () => {
    const root = await fixture()
    const custom = join(root, 'portable-dsh')
    const layout = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, {})
    const setup = desktopDataHomeSetup('reused', custom, custom)

    expect(resolveRecordedDesktopDataHome(layout, setup)).toBe(custom)
  })

  it('accepts only supported DSH homes or empty directories for startup recovery', async () => {
    const root = await fixture()
    const existing = join(root, 'existing')
    const parent = join(root, 'parent')
    const empty = join(root, 'empty')
    const unrelated = join(root, 'unrelated')
    await mkdir(join(existing, 'profiles', 'web'), { recursive: true })
    await writeFile(join(existing, 'profiles', 'web', 'package.json'), '{}\n')
    await mkdir(join(parent, '.dsh'), { recursive: true })
    await writeFile(join(parent, '.dsh', 'settings.yaml'), 'locale: zh\n')
    await mkdir(empty)
    await mkdir(unrelated)
    await writeFile(join(unrelated, 'README.md'), 'not a Harness home\n')

    await expect(resolveDesktopDataHomeRecoverySelection(existing)).resolves.toEqual({
      kind: 'existing', path: existing, entries: ['profiles/web/package.json'],
    })
    await expect(resolveDesktopDataHomeRecoverySelection(parent)).resolves.toEqual({
      kind: 'existing', path: join(parent, '.dsh'), entries: ['settings.yaml'],
    })
    await expect(resolveDesktopDataHomeRecoverySelection(empty)).resolves.toEqual({
      kind: 'empty', path: empty,
    })
    await expect(resolveDesktopDataHomeRecoverySelection(unrelated)).resolves.toBeUndefined()
  })

  it('restores a custom destination created by first-run import', async () => {
    const root = await fixture()
    const source = join(root, '.dsh')
    const custom = join(root, 'imported-dsh')
    const layout = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, {})
    const setup = desktopDataHomeSetup('imported', custom, source)

    expect(resolveRecordedDesktopDataHome(layout, setup)).toBe(custom)
    const withoutSource = { ...setup }
    delete withoutSource.source
    expect(resolveRecordedDesktopDataHome(layout, withoutSource)).toBeUndefined()
  })

  it('reports built-in, custom, and externally managed data homes', async () => {
    const root = await fixture()
    const appData = join(root, 'app-data')
    const official = join(root, '.dsh')
    await mkdir(official, { recursive: true })
    await writeFile(join(official, 'settings.yaml'), 'locale: zh\n')
    const layout = resolveDesktopDataHomeLayout(appData, root, true, {})

    await expect(inspectDesktopDataHomeStatus(layout, layout.dshHome)).resolves.toMatchObject({
      activeKind: 'desktop', officialAvailable: true, managedExternally: false,
    })
    await expect(inspectDesktopDataHomeStatus(layout, official)).resolves.toMatchObject({
      activeKind: 'official', officialAvailable: true,
    })
    await expect(inspectDesktopDataHomeStatus(layout, join(root, 'portable'))).resolves.toMatchObject({
      activeKind: 'custom',
    })
    const explicit = resolveDesktopDataHomeLayout(appData, root, true, { DSH_HOME: join(root, 'external') })
    await expect(inspectDesktopDataHomeStatus(explicit, explicit.dshHome)).resolves.toMatchObject({
      activeKind: 'external', managedExternally: true,
    })
  })

  it('switches records without copying, moving, or deleting either home', async () => {
    const root = await fixture()
    const layout = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, {})
    const desktop = join(layout.desktopRoot, 'dsh-home')
    const official = join(root, '.dsh')
    const custom = join(root, 'portable-dsh')
    const created = join(root, 'new-dsh')
    await mkdir(desktop, { recursive: true })
    await mkdir(official, { recursive: true })
    await mkdir(join(custom, 'profiles', 'web'), { recursive: true })
    await mkdir(created)
    await writeFile(join(desktop, 'settings.yaml'), 'locale: en\n')
    await writeFile(join(official, 'settings.yaml'), 'locale: zh\n')
    await writeFile(join(custom, 'profiles', 'web', 'package.json'), '{}\n')
    await ensureCommunityProfileIdentity(custom)

    const officialDecision = await resolveDesktopDataHomeSwitch(layout, desktop, { kind: 'official' })
    expect(officialDecision).toMatchObject({ changed: true, path: official })
    expect(officialDecision.setup).toMatchObject({ mode: 'reused', dshHome: official, source: official })
    const customDecision = await resolveDesktopDataHomeSwitch(layout, official, { kind: 'custom', path: custom })
    expect(customDecision).toMatchObject({ changed: true, path: custom })
    expect(await resolveEmptyDesktopDataHome(created)).toBe(created)
    const createdDecision = await resolveDesktopDataHomeSwitch(layout, custom, { kind: 'create', path: created })
    expect(createdDecision).toMatchObject({ changed: true, path: created, setup: { mode: 'created' } })
    expect(resolveRecordedDesktopDataHome(layout, createdDecision.setup)).toBe(created)
    expect(await hasDesktopData(created)).toBe(false)
    const desktopDecision = await resolveDesktopDataHomeSwitch(layout, custom, { kind: 'desktop' })
    expect(desktopDecision.setup.mode).toBe('existing')
    expect(await readFile(join(desktop, 'settings.yaml'), 'utf8')).toBe('locale: en\n')
    expect(await readFile(join(official, 'settings.yaml'), 'utf8')).toBe('locale: zh\n')
    expect(await readFile(join(custom, 'profiles', 'web', 'package.json'), 'utf8')).toBe('{}\n')
  })

  it('rejects unavailable, unrecognized, and environment-managed switch targets', async () => {
    const root = await fixture()
    const layout = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, {})
    const unrelated = join(root, 'unrelated')
    await mkdir(unrelated)
    await writeFile(join(unrelated, 'keep.txt'), 'keep')

    await expect(resolveDesktopDataHomeSwitch(layout, layout.dshHome, { kind: 'official' }))
      .rejects.toThrow('official DSH home is unavailable')
    await expect(resolveDesktopDataHomeSwitch(layout, layout.dshHome, { kind: 'custom', path: unrelated }))
      .rejects.toThrow('not a recognized DSH home')
    await expect(resolveDesktopDataHomeSwitch(layout, layout.dshHome, { kind: 'create', path: unrelated }))
      .rejects.toThrow('selected directory is not empty')
    const explicit = resolveDesktopDataHomeLayout(join(root, 'app-data'), root, true, { DSH_HOME: unrelated })
    await expect(resolveDesktopDataHomeSwitch(explicit, unrelated, { kind: 'desktop' }))
      .rejects.toThrow('managed by the launch environment')
  })
})
