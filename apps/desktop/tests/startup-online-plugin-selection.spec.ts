/// <reference types="vite/client" />
// @vitest-environment jsdom
import html from '../src/loading.html?raw'
import { afterEach, expect, it, vi } from 'vitest'
import { installLoadingPage } from '../src/loading-page.ts'
import type { StartupPluginUpdatePrompt } from '../src/startup-online-plugin-updates.ts'

afterEach(() => {
  window.dispatchEvent(new Event('unload'))
})

function showPrompt(prompt: StartupPluginUpdatePrompt) {
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
  window.history.replaceState({}, '', '/loading.html?state=starting&locale=en')
  const invoke = vi.fn(async (channel: string) => (
    channel === 'dsh:desktop:startup-plugin-updates:get'
      ? { id: 'offer-id', prompt, responseFailed: 'Please try again.' }
      : undefined
  ))
  const panel = document.querySelector<HTMLDialogElement>('#startup-plugin-updates')!
  // jsdom does not implement modal focus and backdrop management.
  panel.showModal = () => { panel.open = true }
  panel.close = () => { panel.open = false }
  installLoadingPage({ invoke, on: vi.fn(), removeListener: vi.fn() })
  return { panel, invoke }
}

it('opens an in-page consent dialog and treats Escape as skipping the check', async () => {
  const { panel, invoke } = showPrompt({
    title: 'Update installed plugins', message: 'Check for updates?', dismiss: 'Skip and start', accept: 'Check online',
  })
  await vi.waitFor(() => { expect(panel.open).toBe(true) })
  expect(panel.textContent).toContain('Check for updates?')
  expect(document.activeElement?.textContent).toBe('Skip and start')
  panel.dispatchEvent(new Event('cancel', { cancelable: true }))
  expect(invoke).toHaveBeenCalledWith('dsh:desktop:startup-plugin-updates:select', 'offer-id', false, [])
  await vi.waitFor(() => { expect(panel.open).toBe(false) })
})

it('submits only the checked plugin names', async () => {
  const { panel, invoke } = showPrompt({
    title: 'Update installed plugins', message: 'Select plugins', dismiss: 'Skip and start', accept: 'Download',
    offers: [
      { packageName: 'first-plugin', installedVersion: '1.0.0', version: '2.0.0' },
      { packageName: 'second-plugin', installedVersion: '2.0.0', version: '3.0.0' },
    ],
  })
  await vi.waitFor(() => { expect(panel.open).toBe(true) })
  const rows = panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
  expect(rows).toHaveLength(2)
  rows[0]!.click()
  panel.querySelector<HTMLButtonElement>('#apply-startup-plugin-updates')!.click()
  expect(invoke).toHaveBeenCalledWith('dsh:desktop:startup-plugin-updates:select', 'offer-id', true, ['second-plugin'])
  await vi.waitFor(() => { expect(panel.open).toBe(false) })
})

it('dismisses a result in the same dialog without showing a skip button', async () => {
  const { panel, invoke } = showPrompt({
    title: 'Update installed plugins', message: 'No installable compatible updates were found.', accept: 'Continue',
  })
  await vi.waitFor(() => { expect(panel.open).toBe(true) })
  expect(panel.querySelector<HTMLButtonElement>('#skip-startup-plugin-updates')?.hidden).toBe(true)
  panel.querySelector<HTMLButtonElement>('#apply-startup-plugin-updates')!.click()
  expect(invoke).toHaveBeenCalledWith('dsh:desktop:startup-plugin-updates:select', 'offer-id', true, [])
  await vi.waitFor(() => { expect(panel.open).toBe(false) })
})
