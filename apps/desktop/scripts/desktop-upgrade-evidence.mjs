/** Manual native upgrade runs produce one evidence sheet per target. No installer is launched here. */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import semver from 'semver'

const formats = new Map([
  ['windows-arm64', ['exe', 'zip']],
  ['windows-x64', ['exe', 'zip']],
  ['macos-arm64', ['dmg', 'zip']],
  ['macos-x64', ['dmg', 'zip']],
  ['linux-x64', ['deb', 'rpm']],
])

/** The original Windows identity migration remains a separate installer test. */
export function plan(target, version) {
  if (!formats.has(target) || semver.valid(version) !== version || !semver.gt(version, '0.3.0-rc.2')) {
    throw new Error('Expected a native desktop target and a candidate newer than 0.3.0-rc.2')
  }
  const cases = []
  for (const format of formats.get(target)) {
    for (const baseline of ['0.2.3-alpha.4', '0.3.0-rc.2']) {
      cases.push({
        format, baseline, candidateSha256: null, baselineSha256: null,
        before: null, first: null, restart: null,
        offlineSkip: false, failedUpdateRestored: false, onlineSourceKept: false,
        disabledKept: false, standardUser: false, historyOpened: false, attachmentOpened: false,
      })
    }
  }
  return { target, version, cases }
}

/** Hash only the operator-selected, immutable test fixtures, never their paths or contents in the report. */
export async function fingerprint(session, attachment) {
  const result = {}
  for (const [key, path] of Object.entries({ session, attachment })) {
    const hash = createHash('sha256')
    let size = 0
    for await (const chunk of createReadStream(path)) {
      size += chunk.length
      hash.update(chunk)
    }
    if (!size) throw new Error('Empty upgrade fixture')
    result[key] = hash.digest('hex')
  }
  return result
}

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value)

/** Check completeness and internal consistency, not the authenticity of manual attestations. */
export function verify(target, version, report) {
  const expected = plan(target, version)
  if (report?.target !== target || report.version !== version || !Array.isArray(report.cases)
    || report.cases.length !== expected.cases.length) throw new Error('Wrong target, version or case count')
  const candidates = new Map()
  for (const row of expected.cases) {
    const entry = report.cases.find(item => item?.format === row.format && item.baseline === row.baseline)
    const label = row.format + ' from ' + row.baseline
    if (!entry || !digest(entry.candidateSha256) || !digest(entry.baselineSha256)
      || entry.candidateSha256 === entry.baselineSha256
      || (candidates.has(row.format) && candidates.get(row.format) !== entry.candidateSha256)) {
      throw new Error('Missing or inconsistent package evidence for ' + label)
    }
    candidates.set(row.format, entry.candidateSha256)
    for (const [key, value] of Object.entries(row)) {
      if (value === false && entry[key] !== true) throw new Error(label + ' missing ' + key)
    }
    for (const phase of ['before', 'first', 'restart']) {
      if (entry[phase]?.version !== (phase === 'before' ? row.baseline : version)) throw new Error(label + ' wrong version at ' + phase)
      for (const key of ['session', 'attachment']) {
        if (!digest(entry[phase][key]) || entry[phase][key] !== entry.before[key]) throw new Error(label + ' changed ' + key + ' at ' + phase)
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, a, b, file, ...extra] = process.argv.slice(2)
  if (mode === 'plan' && !file) console.log(JSON.stringify(plan(a, b), null, 2))
  else if (mode === 'fingerprint' && a && b && !file) console.log(JSON.stringify(await fingerprint(a, b)))
  else if (mode === 'verify' && file && !extra.length) verify(a, b, JSON.parse(await readFile(file, 'utf8')))
  else throw new Error('Use plan TARGET VERSION, fingerprint SESSION ATTACHMENT or verify TARGET VERSION REPORT')
}
