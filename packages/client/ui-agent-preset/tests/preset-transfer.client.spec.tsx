// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PresetImport } from '../src/client/PresetImport.tsx'
import { parsePreset, serializePreset } from '../src/client/preset-transfer.ts'
import { en } from '../src/client/locales.ts'

const translations: ReadonlyMap<string, string> = new Map(Object.entries(en))
const translate = (key: string): string => translations.get(key) ?? key
const value = { id: 'original', name: 'Example', description: 'Review only', content: '- name: example' }
afterEach(cleanup)

it('keeps only the publication fields and rejects unknown formats', () => {
  const source = { ...value, history: ['private'] }
  expect(JSON.parse(serializePreset(source))).not.toHaveProperty('history')
  expect(parsePreset(serializePreset(source))).toEqual(value)
  expect(() => parsePreset(JSON.stringify(value))).toThrow()
  expect(() => parsePreset(serializePreset({ ...value, id: '../other' }))).toThrow()
})

it('previews, requires a unique id, and saves only after confirmation', async () => {
  const save = vi.fn(async () => 'restart-required' as const)
  const { container } = render(<PresetImport t={translate} ids={['original']} save={save} />)
  fireEvent.change(container.querySelector('input[type=file]')!, {
    target: { files: [{ size: 110, text: async () => serializePreset(value) }] },
  })
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByText(value.content)).toBeTruthy()
  const confirm = within(dialog).getByRole<HTMLButtonElement>('button', { name: en.presetImport })
  expect(confirm.disabled).toBe(true)
  expect(save).not.toHaveBeenCalled()
  fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'copy' } })
  fireEvent.click(confirm)
  await waitFor(() => { expect(screen.getByRole('status').textContent).toBe(en.presetRestart) })
  expect(save).toHaveBeenCalledExactlyOnceWith({ ...value, id: 'copy' })
})
