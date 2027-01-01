#!/usr/bin/env node

import { execFileSync } from 'node:child_process'

const SHA = /^[0-9a-f]{40}$/u
const PLATFORMS = new Set(['windows', 'macos', 'linux'])
const PLATFORM_ONLY = new Map([
  ['apps/desktop/electron-builder.yml', ['windows']],
  ['apps/desktop/electron-builder.macos.yml', ['macos']],
  ['apps/desktop/electron-builder.linux.yml', ['linux']],
  ['apps/desktop/build/installer-removal.ps1', ['windows']],
  ['apps/desktop/tests/windows-installer-removal-integration.spec.ts', ['windows']],
  ['apps/desktop/scripts/prepare-windows-runtime.mjs', ['windows']],
  ['apps/desktop/scripts/prepare-unix-runtime.mjs', ['macos', 'linux']],
  ['apps/desktop/scripts/sign-macos-adhoc.cjs', ['macos']],
  ['apps/desktop/scripts/smoke-windows-package.ps1', ['windows']],
  ['apps/desktop/scripts/smoke-windows-unpacked.mjs', ['windows']],
  ['apps/desktop/scripts/runtime-deploy-config.test.mjs', ['windows']],
])

export function affectedPlatforms(path) {
  // Release orchestration code is not copied into any installer.
  if (path.startsWith('.agents/skills/open-dsh-desktop-release-packaging/')) return []
  const explicit = PLATFORM_ONLY.get(path)
  if (explicit !== undefined) return explicit
  // These scripts qualify final macOS artifacts, but electron-builder excludes
  // them from app.asar and extraResources on every target.
  if (/^apps\/desktop\/scripts\/smoke-macos-package(?:\.test)?\.mjs$/u.test(path)) return ['macos']
  return ['windows', 'macos', 'linux']
}

const PACKAGE_WORKFLOW = '.github/workflows/desktop-packages.yml'
const OLD_MACOS_ARM_RUNNER = '          - arch: arm64\n            runner: macos-15\n'
const NEW_MACOS_ARM_RUNNER = '          - arch: arm64\n            runner: macos-26\n'

const OLD_MACOS_INTEL_RUNNER = '          - arch: x64\n            runner: macos-15-intel\n'
const NEW_MACOS_INTEL_RUNNER = '          - arch: x64\n            runner: macos-26-intel\n'

function isOnlyMacOSRunnerChange(oldSha, sourceSha, run) {
  const read = sha => run('git', ['show', `${sha}:${PACKAGE_WORKFLOW}`], { encoding: 'utf8' })
  const before = read(oldSha)
  const after = read(sourceSha)
  return [
    [OLD_MACOS_ARM_RUNNER, NEW_MACOS_ARM_RUNNER],
    [OLD_MACOS_INTEL_RUNNER, NEW_MACOS_INTEL_RUNNER],
  ].some(([oldRunner, newRunner]) => {
    const start = before.indexOf(oldRunner)
    return start >= 0 && start === before.lastIndexOf(oldRunner)
      && before.replace(oldRunner, newRunner) === after
  })
}

export function checkPlatformReuse(platform, oldSha, sourceSha, run = execFileSync) {
  if (!PLATFORMS.has(platform) || !SHA.test(oldSha) || !SHA.test(sourceSha)) {
    throw new Error('expected a platform and two full Git commit IDs')
  }
  if (oldSha === sourceSha) return { changed: [], affected: [] }
  try {
    run('git', ['merge-base', '--is-ancestor', oldSha, sourceSha], { stdio: 'pipe' })
  } catch {
    throw new Error(`cannot reuse ${platform}: ${oldSha} is not an available ancestor of ${sourceSha}`)
  }
  const changed = run('git', ['diff', '--name-only', '--no-renames', `${oldSha}..${sourceSha}`], { encoding: 'utf8' })
    .trim().split('\n').filter(Boolean)
  const affected = changed.filter((path) => {
    if (path === PACKAGE_WORKFLOW && platform !== 'macos' && isOnlyMacOSRunnerChange(oldSha, sourceSha, run)) return false
    return affectedPlatforms(path).includes(platform)
  })
  if (affected.length > 0) {
    throw new Error(`cannot reuse ${platform}: source changes affect it: ${affected.join(', ')}`)
  }
  return { changed, affected }
}

if (process.argv[1]?.endsWith('/check-release-platform-reuse.mjs')) {
  const [, , platform, oldSha, sourceSha] = process.argv
  try {
    const result = checkPlatformReuse(platform, oldSha, sourceSha)
    console.log(`release reuse: ${platform} from ${oldSha} is compatible with ${sourceSha} (${result.changed.length} changed paths checked)`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
