import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fingerprint, plan, verify } from './desktop-upgrade-evidence.mjs'

const version = '0.3.0-rc.3'
for (const [target, formats] of Object.entries({
  'windows-x64': ['exe', 'zip'], 'linux-x64': ['deb', 'rpm'],
  'macos-arm64': ['dmg', 'zip'], 'macos-x64': ['dmg', 'zip'],
})) {
  test('requires both upgrade baselines, formats and starts on ' + target, async () => {
    const report = plan(target, version)
    assert.deepEqual(report.cases.map(row => row.format), formats.flatMap(format => [format, format]))
    assert.throws(() => verify(target, version, report))
    const data = await fingerprint(import.meta.filename, new URL('./desktop-upgrade-evidence.mjs', import.meta.url))
    for (const row of report.cases) {
      Object.assign(row, {
        candidateSha256: 'a'.repeat(64), baselineSha256: 'b'.repeat(64),
        before: { ...data, version: row.baseline }, first: { ...data, version }, restart: { ...data, version },
        offlineSkip: true, failedUpdateRestored: true, onlineSourceKept: true,
        disabledKept: true, standardUser: true, historyOpened: true, attachmentOpened: true,
      })
    }
    verify(target, version, report)
    for (const mutate of [
      rows => rows.pop(), rows => { rows[0] = rows[1] }, rows => { rows[0].restart.attachment = '0'.repeat(64) },
      rows => { rows[0].first.version = rows[0].baseline }, rows => { rows[0].disabledKept = false },
      rows => { rows[0].candidateSha256 = 'c'.repeat(64) }, rows => { rows[0].first = null },
    ]) {
      const copy = structuredClone(report)
      mutate(copy.cases)
      assert.throws(() => verify(target, version, copy))
    }
  })
}
test('rejects self upgrades and unknown targets', () => {
  assert.throws(() => plan('linux-x64', '0.3.0-rc.2'))
  assert.throws(() => plan('linux', version))
})
