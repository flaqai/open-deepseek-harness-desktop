import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { nodeRuntimeArchivesByTarget, nodeVersion } from './node-runtime-pins.mjs'

test('pins the official Node 24.22.3 desktop runtime archives', () => {
  assert.equal(nodeVersion, '24.22.3')
  assert.deepEqual(nodeRuntimeArchivesByTarget, {
    'darwin-arm64': {
      name: 'node-v24.22.3-darwin-arm64.tar.gz',
      sha256: 'ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd',
    },
    'darwin-x64': {
      name: 'node-v24.22.3-darwin-x64.tar.gz',
      sha256: '977614af0504c81045e7fd85596dbca0e5f951b96681516dadafedcca8c447f7',
    },
    'linux-x64': {
      name: 'node-v24.22.3-linux-x64.tar.gz',
      sha256: '061ec3e3062115705b56b51fa9cc330ab50d34b6969387d4e4b1a50c6809acc2',
    },
    'win32-arm64': {
      name: 'node-v24.22.3-win-arm64.zip',
      sha256: 'b3cc74a295b39d4f273271e96f58c06dd2b35757ca12abec64c7d0598b434f14',
    },
    'win32-x64': {
      name: 'node-v24.22.3-win-x64.zip',
      sha256: 'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f',
    },
  })
})

test('keeps the nvm development version aligned with the packaged Node runtime', async () => {
  const version = await readFile(new URL('../../../.nvmrc', import.meta.url), 'utf8')
  assert.equal(version.trim(), nodeVersion)
})

test('keeps every runtime digest in canonical SHA-256 form', () => {
  assert.deepEqual(Object.keys(nodeRuntimeArchivesByTarget).sort(), [
    'darwin-arm64',
    'darwin-x64',
    'linux-x64',
    'win32-arm64',
    'win32-x64',
  ])
  for (const archive of Object.values(nodeRuntimeArchivesByTarget)) {
    assert.match(archive.name, new RegExp(`^node-v${nodeVersion}-.+\\.(?:tar\\.gz|zip)$`))
    assert.match(archive.sha256, /^[0-9a-f]{64}$/)
  }
})

test('keeps both workspace runtime locks and first-deployment validation on the packaged Node', async () => {
  const targets = { 'mac-arm64': 'darwin-arm64', 'mac-x64': 'darwin-x64', 'win-arm64': 'win32-arm64', 'win-x64': 'win32-x64', 'linux-x64': 'linux-x64' }
  for (const path of ['./primary-runtime-lock.json', '../../../scripts/primary-runtime/lock.json']) {
    const lock = JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))
    assert.equal(lock.nodeVersion, nodeVersion, path)
    for (const [target, packagedTarget] of Object.entries(targets)) {
      const archive = nodeRuntimeArchivesByTarget[packagedTarget]
      assert.equal(`node-v${nodeVersion}-${lock.targets[target].nodeArchive}`, archive.name, `${path}: ${target}`)
      assert.equal(lock.targets[target].nodeSha256, archive.sha256, `${path}: ${target}`)
    }
    if (lock.targets['linux-arm64'] !== undefined) {
      assert.equal(lock.targets['linux-arm64'].nodeSha256, '261af2af250dfd7e9f25cf151d1b2713a0adf8f10a9ad116c4947f68627affe8')
    }
  }
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8')
  assert.ok(main.includes(`candidate.identity.nodeVersion === '${nodeVersion}'`), 'first deployment must accept the newly built Profile')
})

function assertLiteralWorkflowPins(source, label) {
  const versions = { 22: '22.23.4', 24: nodeVersion, 26: '26.13.1' }
  for (const match of source.matchAll(/^\s*(?:PRIMARY_NODE_VERSION|node-version):\s*['"]?(22|24|26)([.\d]*)['"]?\s*$/gmu)) {
    assert.equal(match[1] + match[2], versions[match[1]], `${label}: unsupported security baseline`)
  }
}

test('build and publication inputs use the fixed security runtime', async () => {
  const workflows = new URL('../../../.github/workflows/', import.meta.url)
  for (const name of await readdir(workflows)) {
    if (name.endsWith('.yml')) assertLiteralWorkflowPins(await readFile(new URL(name, workflows), 'utf8'), name)
  }

})

test('workflow security checks reject stale and floating literal Node pins', () => {
  for (const source of ["PRIMARY_NODE_VERSION: '24.17.0'", 'node-version: 24', 'node-version: 22.23.3', 'node-version: 26.12.1']) {
    assert.throws(() => assertLiteralWorkflowPins(source, 'negative control'), /unsupported security baseline/u)
  }
})
