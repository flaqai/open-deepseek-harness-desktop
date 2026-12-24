// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { zh as common } from '@deepseek-ai/dsh-client-locale/src/locales/zh.ts'
import { zh } from '../src/client/locales.ts'
import { SafeModeBar } from '../src/client/SafeModeBar.tsx'
import type { RepairState } from '../src/client/safe-mode.ts'

afterEach(cleanup)

function renderBar(state: RepairState | null) {
  const props = {
    useRepair: (select: (value: RepairState | null) => unknown) => select(state),
    t: makeTranslate(zh, common),
    configureModels: vi.fn(async () => {}),
    openRepair: vi.fn(async () => {}),
    recheck: vi.fn(async () => 'verified'),
    back: vi.fn(async () => {}),
  }
  render(<SafeModeBar {...props as unknown as ComponentProps<typeof SafeModeBar>} />)
  return props
}

it('adds no recovery controls to a normal window', () => {
  renderBar(null)
  expect(screen.queryByRole('button')).toBeNull()
})

it('shows the isolated warning, summary and model settings when the model is unavailable', async () => {
  const props = renderBar({ isolated: true, phase: 'model', draft: 'summary' })
  expect(screen.getByText(zh['safe.isolated'])).toBeTruthy()
  fireEvent.click(screen.getByText(zh['safe.model']))
  expect(screen.getByText('summary')).toBeTruthy()
  fireEvent.click(screen.getByText(zh['safe.settings']))
  await waitFor(() => { expect(screen.getByText(zh['safe.retry']).hasAttribute('disabled')).toBe(false) })
  expect(props.configureModels).toHaveBeenCalledOnce()
  expect(props.openRepair).not.toHaveBeenCalled()
})

it('rechecks and returns to diagnostics independently from sending', async () => {
  const props = renderBar({ isolated: false, phase: 'accepted', draft: '' })
  expect(screen.getByText(zh['safe.mode'])).toBeTruthy()
  fireEvent.click(screen.getByText(zh['safe.check']))
  expect(await screen.findByText('verified')).toBeTruthy()
  fireEvent.click(screen.getByText(zh['safe.close']))
  fireEvent.click(screen.getByText(zh['safe.back']))
  await waitFor(() => { expect(props.back).toHaveBeenCalledOnce() })
  expect(props.openRepair).not.toHaveBeenCalled()
})
