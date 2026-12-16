import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { verifyPreinstalledComputerUse } from '../scripts/preinstalled-browser-providers.mjs'

it('requires the built-in Computer Use package matching the deployed Web bundle without a community SDK', () => {
  const root = mkdtempSync(join(tmpdir(), 'desktop-cua-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  const version = '1.0.0'
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version }))
  const install = (name: string, selectedVersion: string) => {
    const path = join(root, 'node_modules', name)
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'package.json'), JSON.stringify({ name, version: selectedVersion }))
  }
  install('@deepseek-ai/dsh-web-app', version)
  expect(() => { verifyPreinstalledComputerUse(root) }).toThrow('missing offline dependency')
  install('@deepseek-ai/dsh-cua', '0.9.0')
  expect(() => { verifyPreinstalledComputerUse(root) }).toThrow('does not match Harness')
  install('@deepseek-ai/dsh-cua', version)
  expect(() => { verifyPreinstalledComputerUse(root) }).not.toThrow()
})
