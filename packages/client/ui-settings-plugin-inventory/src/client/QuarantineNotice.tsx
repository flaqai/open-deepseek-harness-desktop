import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PluginRepairNoticeRequest, QuarantineNoticeItem } from '@deepseek-ai/dsh-host-plugin-inventory/types'
import { Button, IconWarningOutline16, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './QuarantineNotice.module.css'

/** Host operations used by the global, one-shot quarantine notice. */
export interface QuarantineNoticeInjected {
  /** Read the durable repair notification and quarantine records. */
  list: () => Promise<readonly QuarantineNoticeItem[]>
  /** Observe profile mutations or a new host connection. */
  subscribe: (refresh: () => void) => () => void
  /** Acknowledge only the retained notification, without changing quarantine state. */
  dismissDependencyHealth: (request: PluginRepairNoticeRequest) => Promise<boolean>
  /** Open the existing diagnostics settings section. */
  openDiagnostics: () => void
}

/** Props assembled for the root shell overlay. */
export type QuarantineNoticeProps =
  PropsRuntime<'shell.overlay'>
  & PropsLocale<'settings.pluginInventory'>
  & InjectFace<QuarantineNoticeInjected>

type Notice = {
  readonly fingerprint: string
  readonly records: readonly QuarantineNoticeItem[]
}

/** Return a stable notification only while a quarantine repair remains unacknowledged. */
export function quarantineNotice(records: readonly QuarantineNoticeItem[]): Notice | null {
  if (records.length === 0) return null
  return {
    fingerprint: records.map(record => record.quarantineId).sort().join('\n'),
    records,
  }
}

/**
 * Notify users when a guarded install or a restart-time Loader recovery quarantines a plugin.
 * The Host report is durable, so the same component covers an immediate repair and the first
 * healthy render after an automatic restart without inventing a second notification store.
 */
export function QuarantineNotice({
  list,
  subscribe,
  dismissDependencyHealth,
  openDiagnostics,
  t,
}: QuarantineNoticeProps): ReactNode {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [actionError, setActionError] = useState(false)
  const acknowledged = useRef<string | null>(null)

  useEffect(() => {
    let disposed = false
    let pending = false
    let dirty = true
    const read = (): void => {
      if (disposed || pending || !dirty || document.visibilityState === 'hidden') return
      dirty = false
      pending = true
      void list().then((records) => {
        if (disposed || dirty) return
        const next = quarantineNotice(records)
        setNotice(next?.fingerprint === acknowledged.current ? null : next)
      }).catch(() => {
        // A reconnect or the next profile change retries the read.
      }).finally(() => {
        pending = false
        if (dirty) read()
      })
    }
    const unsubscribe = subscribe(() => {
      dirty = true
      read()
    })
    document.addEventListener('visibilitychange', read)
    read()
    return () => {
      disposed = true
      unsubscribe()
      document.removeEventListener('visibilitychange', read)
    }
  }, [list, subscribe])

  const acknowledge = useCallback((after?: () => void): void => {
    if (notice === null) return
    const current = notice
    acknowledged.current = current.fingerprint
    setNotice(null)
    setActionError(false)
    after?.()
    void dismissDependencyHealth({ profile: 'web' }).catch(() => {
      acknowledged.current = null
      setNotice(current)
      setActionError(true)
    })
  }, [notice, dismissDependencyHealth])
  const dismiss = useCallback(() => { acknowledge() }, [acknowledge])
  const inspect = useCallback(() => { acknowledge(openDiagnostics) }, [acknowledge, openDiagnostics])

  return (
    <Modal
      open={notice !== null}
      onClose={dismiss}
      closeLabel={t('quarantineNotice.dismiss')}
      title={t('quarantineNotice.title')}
      description={t('quarantineNotice.description')}
      className={css.dialog ?? ''}
      footer={(
        <div className={css.actions}>
          <Button variant="outline" onClick={dismiss}>
            {t('quarantineNotice.dismiss')}
          </Button>
          <Button variant="primary" onClick={inspect}>
            {t('quarantineNotice.openDiagnostics')}
          </Button>
        </div>
      )}
    >
      <div className={css.body} role="status">
        <span className={css.icon} aria-hidden="true"><IconWarningOutline16 size={18} /></span>
        <div>
          <strong>{t('quarantineNotice.count').replace('{count}', String(notice?.records.length ?? 0))}</strong>
          <ul>
            {notice?.records.map(record => (
              <li key={record.quarantineId}>
                <code>{record.packageName}</code>
                <span>{t(`health.quarantine.analysis.${record.reason}`)}</span>
              </li>
            ))}
          </ul>
          <p>{t('quarantineNotice.safe')}</p>
          {actionError ? <p className={css.error} role="alert">{t('quarantineNotice.dismissFailed')}</p> : null}
        </div>
      </div>
    </Modal>
  )
}
