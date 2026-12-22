import { useCallback, useMemo, useState } from 'react'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { IconQueueOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceBrowserProps } from '../contract/slots.ts'
import css from './TaskCenter.module.css'

type Props = Pick<WorkspaceBrowserProps, 'wide' | 't' | 'open' | 'stopTask' | 'useSessionAccess' | 'useSessionStatus'> & {
  list: SessionListState
  workspaces: readonly WorkspaceView[]
  archived: readonly SessionId[]
}

const filters = ['all', 'pending', 'running', 'failed', 'unread', 'ended'] as const
type Filter = typeof filters[number]
type Task = {
  session: SessionSummary
  group: Exclude<Filter, 'all'>
  action: 'approval' | 'question' | 'plan' | Exclude<Filter, 'all'>
}

function StopTask({ id, stopTask, useSessionAccess, t }: Pick<Props, 'stopTask' | 'useSessionAccess' | 't'> & { id: SessionId }) {
  const allowed = useSessionAccess(id, 'session/cancel')
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'error'>('idle')
  if (!allowed) return null
  return (
    <div className={css.buttons}>
      {step === 'error' && <span role="alert">{t('tasks.error')}</span>}
      {step === 'confirm' && <button type="button" onClick={() => { setStep('idle') }}>{t('cancel')}</button>}
      <button
        type="button" disabled={step === 'busy'}
        onClick={() => {
          if (step !== 'confirm') {
            setStep('confirm')
            return
          }
          setStep('busy')
          void stopTask(id).then(() => { setStep('idle') }, () => { setStep('error') })
        }}
      >
        {step === 'confirm' ? t('tasks.confirm') : t('tasks.stop')}
      </button>
    </div>
  )
}

/**
 * Browse active and unread work without acquiring background Session bindings.
 * @param props - Workspace snapshots, status subscription and scoped commands.
 * @returns a sidebar entry and its live, cross-workspace dialog.
 */
export function TaskCenter({ wide, t, list, workspaces, archived, useSessionStatus, useSessionAccess, open, stopTask }: Props) {
  const statuses = useSessionStatus(state => state)
  const [show, setShow] = useState(false)
  const close = useCallback(() => { setShow(false) }, [])
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const hidden = useMemo(() => new Set(archived), [archived])
  const groups = useMemo(() => {
    const result: Record<Task['group'], Task[]> = { pending: [], running: [], failed: [], unread: [], ended: [] }
    for (const session of Object.values(list.byId)) {
      if (hidden.has(session.id)) continue
      const state = statuses.get(session.id)
      const kind = state?.pendingInteraction?.kind
      if (kind !== undefined) {
        const action = kind === 'plan-review' ? 'plan' : kind === 'approval' || kind === 'question' ? kind : 'pending'
        result.pending.push({ session, group: 'pending', action })
      } else if (state?.running ?? session.running) {
        result.running.push({ session, group: 'running', action: 'running' })
      } else if (state?.completionFailed || state?.lastOutcome === 'failed') {
        result.failed.push({ session, group: 'failed', action: 'failed' })
      } else if (state?.completionUnread) {
        result.unread.push({ session, group: 'unread', action: 'unread' })
      } else if (state?.lastOutcome === 'ended') {
        result.ended.push({ session, group: 'ended', action: 'ended' })
      }
    }
    return result
  }, [list.byId, statuses, hidden])
  const rows = useMemo(() => {
    if (!show) return []
    const names = new Map<SessionId, string>()
    for (const workspace of workspaces) {
      for (const id of workspace.sessionIds) names.set(id, workspace.title)
    }
    return Object.values(groups).flatMap(items => items.slice().sort((a, b) => b.session.updatedAt - a.session.updatedAt))
      .map((task) => {
        const { id, parentId } = task.session
        const label = names.get(id) ?? (parentId && (names.get(parentId) ?? list.byId[parentId]?.displayTitle))
        return { ...task, label }
      })
  }, [show, workspaces, groups, list.byId])
  const needle = query.trim().toLowerCase()
  const visible = rows.filter(row => (filter === 'all' || row.group === filter)
    && (!needle || row.session.displayTitle.toLowerCase().includes(needle) || row.label?.toLowerCase().includes(needle)))
  const ready = list.phase === 'ready'
  const pending = groups.pending.length
  const active = groups.running.length
  return (
    <>
      <button
        type="button" className={wide ? css.entry : css.rail} aria-haspopup="dialog"
        title={t('tasks.title')} aria-label={t('tasks.title')}
        onClick={() => { setQuery(''); setFilter('all'); setShow(true) }}
      >
        <IconQueueOutlineRegular size={16} />
        {wide && <span>{t('tasks.title')}</span>}
        {ready && pending > 0 && <strong title={t('tasks.pending')}>{pending}</strong>}
        {ready && wide && active > 0 && <small title={t('tasks.running')}>{active}</small>}
      </button>
      <Modal open={show} onClose={close} title={t('tasks.title')} closeLabel={t('close')} className={css.dialog ?? ''}>
        <input
          type="search" data-modal-autofocus="" className={css.search} aria-label={t('tasks.search')}
          placeholder={t('tasks.search')} value={query} onChange={(event) => { setQuery(event.target.value) }}
        />
        <div className={css.filters}>
          {filters.map(key => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => { setFilter(key) }}>
              {t(`tasks.${key}`)} {key === 'all' ? rows.length : groups[key].length}
            </button>
          ))}
        </div>
        {!ready && <p role="status">{t('tasks.loading')}</p>}
        {ready && visible.length === 0 && <p role="status">{t('tasks.empty')}</p>}
        {ready && visible.map(({ session, label, action, group }) => (
          <div className={css.row} key={session.id}>
            <button type="button" className={css.jump} onClick={() => { setShow(false); open(session.id) }}>
              <span>{session.displayTitle || t('session.untitled')}<small>{label ?? t('group.ungrouped')}</small></span>
              <small data-group={group}>{t(`tasks.${action}`)}</small>
            </button>
            {group === 'running' && <StopTask id={session.id} useSessionAccess={useSessionAccess} stopTask={stopTask} t={t} />}
          </div>
        ))}
      </Modal>
    </>
  )
}
