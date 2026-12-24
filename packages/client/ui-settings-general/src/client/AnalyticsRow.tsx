/** Live, opt-in product analytics, separate from session log uploads. */
import { useCallback, useState } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './DeveloperToolsRow.module.css'

/** Host-accepted collection preference and its writer. */
export interface AnalyticsRowInjected {
  hooks: { analytics: ObservableSnapshot<ConfigFormSnapshot<{ enabled: boolean }>> }
  setEnabled(enabled: boolean): Promise<boolean>
}

/**
 * Show the active policy without optimistically enabling collection.
 * @param props - Host settings and translated labels.
 * @returns the General Settings data row.
 */
export function AnalyticsRow({ useAnalytics, setEnabled, t }:
  PropsRuntime<'settings.general.group.data.item'> & PropsLocale<'settings'> & InjectFace<AnalyticsRowInjected>) {
  const policy = useAnalytics(value => value)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = useCallback((enabled: boolean): void => {
    setFailed(false)
    setBusy(true)
    void setEnabled(enabled).then((ok) => { setFailed(!ok) }, () => { setFailed(true) }).finally(() => { setBusy(false) })
  }, [setEnabled])
  return <div className={css.row}>
    <div>
      <div className={css.title}>{t('analytics.title')}</div>
      <div className={css.description}>{t('analytics.description')}</div>
      {failed && <div role="alert">{t('developerTools.error')}</div>}
    </div>
    <Switch checked={policy.value?.enabled === true} label={t('analytics.title')}
      disabled={busy || policy.status !== 'ready' || !policy.writable} onChange={change} />
  </div>
}
