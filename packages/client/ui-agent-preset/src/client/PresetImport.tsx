/** Local preview followed by an explicit, owner-only profile write. */
import { type KeyboardEvent, useCallback, useRef, useState } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AgentPresetSectionProps } from './AgentPresetSection.tsx'
import { maxPresetBytes, parsePreset, presetIdPattern, type PortablePreset } from './preset-transfer.ts'
import { trapPresetReaderTab } from './PresetGuideDialog.tsx'
import css from './AgentPresetSection.module.css'

export type ImportPreset = (value: PortablePreset) => Promise<'applied' | 'restart-required' | 'failed'>

/** Select a local JSON document, review its instructions and resolve duplicate ids before saving. */
export function PresetImport({ t, save, ids }: {
  t: AgentPresetSectionProps['t']
  save: ImportPreset
  ids: readonly string[]
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<PortablePreset | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string>('')
  const conflict = draft !== null && (!presetIdPattern.test(draft.id) || ids.includes(draft.id))
  async function select(value: File): Promise<void> {
    setBusy(true)
    setStatus('')
    try {
      if (value.size > maxPresetBytes) throw new Error('Preset too large')
      setDraft(parsePreset(await value.text()))
    } catch { setStatus(t('presetInvalid')) }
    finally { setBusy(false) }
  }
  const openFile = useCallback((): void => { file.current?.click() }, [])
  const close = useCallback((): void => { if (!busy) { setDraft(null); setStatus(''); trigger.current?.focus() } }, [busy])
  const handleKey = useCallback((event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
    } else trapPresetReaderTab(event)
  }, [close])
  const confirm = useCallback(async (): Promise<void> => {
    if (draft === null || conflict || busy) return
    setBusy(true)
    setStatus('')
    try {
      const result = await save(draft)
      if (result === 'failed') setStatus(t('presetFailed'))
      else {
        setStatus(t(result === 'applied' ? 'presetSaved' : 'presetRestart'))
        setDraft(null)
      }
    } catch { setStatus(t('presetFailed')) }
    finally { setBusy(false) }
  }, [busy, conflict, draft, save, t])
  const updateId = useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    if (draft) setDraft({ ...draft, id: event.target.value })
    setStatus('')
  }, [draft])
  const submit = useCallback((): void => { void confirm() }, [confirm])
  return <>
    <input type="file" hidden accept=".json" ref={file} onChange={(event) => {
      const selected = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (selected) void select(selected)
    }} />
    <Button className={css.importButton} ref={trigger} variant="outline" disabled={busy} onClick={openFile}>{t('presetImport')}</Button>
    {draft === null && status && <p role="status">{status}</p>}
    <Modal open={draft !== null} title={t('presetImport')} className={css.dialog as string}
      onKeyDownCapture={handleKey} onClose={close} closeLabel={t('close')}
      footer={<Button variant="primary" disabled={busy || conflict} onClick={submit}>{t('presetImport')}</Button>}>
      {draft === null ? null : <>
        <strong>{draft.name}</strong>
        <p>{draft.description}</p>
        <label>{t('presetId')} <Input tabIndex={0} autoFocus value={draft.id} maxLength={64} disabled={busy} aria-invalid={conflict}
          onChange={updateId} /></label>
        {conflict && <p role="alert" className={css.error}>{t('presetConflict')}</p>}
        <p>{t('presetTrust')}</p>
        {status && <p className={css.error} role="alert">{status}</p>}
        <pre className={css.viewerCode}>{draft.content}</pre>
      </>}
    </Modal>
  </>
}
