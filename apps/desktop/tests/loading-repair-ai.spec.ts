/// <reference types="vite/client" />
// @vitest-environment jsdom
import html from '../src/loading.html?raw'
import { afterEach, expect, it, vi } from 'vitest'
import { installLoadingPage } from '../src/loading-page.ts'

const start = 'dsh:desktop:recovery:ai-start'
const handoff = 'dsh:desktop:recovery:ai-export'

function button(name: string) {
  return document.querySelector<HTMLButtonElement>(`#repair-ai-${name}`)!
}

function mount(search: string, result?: unknown) {
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML
  window.history.replaceState({}, '', `/loading.html?${search}`)
  const panel = document.querySelector<HTMLDialogElement>('#repair-ai')!
  panel.showModal = () => { panel.open = true }
  panel.close = () => { panel.open = false }
  const invoke = vi.fn(async (channel: string) => {
    if (channel !== handoff && channel !== start) return { managedExternally: false }
    if (result instanceof Error) throw result
    return result
  })
  installLoadingPage({ invoke, on: vi.fn(), removeListener: vi.fn() })
  return { panel, invoke }
}

afterEach(() => {
  window.dispatchEvent(new Event('unload'))
  document.body.classList.remove('recovery')
  vi.unstubAllGlobals()
})

it.each(['state=failed&mode=shutdown', 'state=starting'])('does not offer AI repair during %s', (search) => {
  mount(search)
  expect(button('open')).toBeNull()
})

it('opens and dismisses without sending, and preserves the guardian timeout diagnosis', () => {
  const { panel, invoke } = mount('state=failed&locale=zh&diagnosticCode=desktop.process-guardian-timeout')
  expect(document.querySelector('#description')?.textContent).toContain('无需重置')
  expect(button('open').textContent).toBe('让 AI 处理')
  button('open').click()
  expect(panel.open).toBe(true)
  expect(document.activeElement).toBe(button('close'))
  button('close').click()
  expect(panel.open).toBe(false)
  expect(invoke).not.toHaveBeenCalledWith(start)
  expect(invoke).not.toHaveBeenCalledWith(handoff)
})

it('starts once and re-enables offline handoff after failure', async () => {
  const { invoke } = mount('state=failed&locale=en', new Error('private details'))
  button('open').click()
  button('start').click()
  button('start').click()
  expect(button('export').disabled).toBe(true)
  expect(invoke.mock.calls.filter(([channel]) => channel === start)).toHaveLength(1)
  await vi.waitFor(() => { expect(button('export').disabled).toBe(false) })
  expect(document.querySelector('#repair-ai-status')?.textContent).toContain('Could not start')
  expect(document.body.textContent).not.toContain('private details')
})

it('shows the saved directory, copies the supplied prompt and never starts a session', async () => {
  const writeText = vi.fn()
  const { invoke } = mount('state=failed&locale=en', { saved: true, directory: '/tmp/example', prompt: 'Read README.md' })
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  button('open').click()
  button('export').click()
  await vi.waitFor(() => { expect(button('copy').hidden).toBe(false) })
  expect(document.querySelector('#repair-ai-status')?.textContent).toContain('/tmp/example')
  button('copy').click()
  expect(writeText).toHaveBeenCalledWith('Read README.md')
  expect(invoke).not.toHaveBeenCalledWith(start)
})
