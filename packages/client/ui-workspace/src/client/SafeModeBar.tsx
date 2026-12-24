import { useState } from 'react'
import type { HostObservable, PropsHooks, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RepairState } from './safe-mode.ts'
import css from './SafeModeBar.module.css'

type SafeModeHooks = {
  repair: HostObservable<RepairState | null>
}

type Props = PropsRuntime<'shell.overlay'> & PropsLocale<'workspace'> & PropsHooks<SafeModeHooks> & {
  configureModels: () => Promise<void>
  openRepair: () => Promise<void>
  recheck: () => Promise<string>
  back: () => Promise<void>
}

/** Persistent recovery entry, independent of the selected Session and sidebar state. */
export function SafeModeBar({ useRepair, t, openRepair, recheck, back, configureModels }: Props) {
  const state = useRepair(value => value)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  if (state === null) return null
  const run = (action: () => Promise<string | void>): void => {
    setBusy(true)
    setFeedback('')
    void action().then((value) => { setFeedback(value ?? '') }, () => {
      setFeedback(t('safe.error'))
    }).finally(() => { setBusy(false) })
  }
  const pending = state.phase === 'failed' || state.phase === 'model'
  return <section data-safe-mode={state.isolated ? 'isolated' : 'workspace'} className={css.bar}>
    <strong>{state.isolated ? t('safe.isolated') : t('safe.mode')}</strong>
    <button type="button" disabled={busy || state.phase === 'opening'} onClick={() => { run(openRepair) }}>
      {pending ? t('safe.retry') : t('safe.repair')}
    </button>
    <button type="button" disabled={busy} onClick={() => { run(recheck) }}>{t('safe.check')}</button>
    <button type="button" disabled={busy} onClick={() => { run(back) }}>{t('safe.back')}</button>
    {(pending || feedback !== '') && <div className={css.notice} role="status">
      {feedback !== '' && <div>{feedback} <button type="button" onClick={() => { setFeedback('') }}>{t('safe.close')}</button></div>}
      {state.phase === 'model' && <button type="button" disabled={busy} onClick={() => { run(configureModels) }}>
        {t('safe.settings')}
      </button>}
      {pending && <details>
        <summary>{state.phase === 'model' ? t('safe.model') : t('safe.error')}</summary>
        <pre>{state.draft}</pre>
      </details>}
    </div>}
  </section>
}
