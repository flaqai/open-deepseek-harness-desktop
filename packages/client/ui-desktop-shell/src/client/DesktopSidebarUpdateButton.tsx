/** Sidebar-foot call to action for an available desktop update. */

import { useCallback, useSyncExternalStore } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { DEVELOPMENT_RELEASE_VERSION, type DesktopShellController } from './controller.ts'
import { releaseDownloadLabel, selectedReleaseDownload } from './release-download-presentation.ts'
import css from './DesktopSidebarUpdateButton.module.css'

export interface DesktopSidebarUpdateButtonInjected {
  controller: DesktopShellController
  openUpdates: () => void
}

export type DesktopSidebarUpdateButtonProps = PropsRuntime<'sidebar.settings.action'>
  & PropsLocale<'desktop-shell'>
  & InjectFace<DesktopSidebarUpdateButtonInjected>

/** Render a blue update action immediately beside Settings in wide mode. */
export function DesktopSidebarUpdateButton({ controller, openUpdates, t, wide }: DesktopSidebarUpdateButtonProps) {
  const subscribe = useCallback((listener: () => void) => controller.subscribe(listener), [controller])
  const getSnapshot = useCallback(() => controller.getSnapshot(), [controller])
  const state = useSyncExternalStore(subscribe, getSnapshot)
  const version = state.release.phase === 'available'
    ? state.release.latestVersion
    : state.release.phase === 'unsupported' && state.simulatedReleaseAvailable
      ? DEVELOPMENT_RELEASE_VERSION
      : undefined
  const downloadLabel = releaseDownloadLabel(selectedReleaseDownload(state.release, state.releaseDownload))
  if (!wide || (version === undefined && downloadLabel === undefined)) return null
  const label = downloadLabel === undefined ? t('release.badge', { version: version ?? '' }) : t(downloadLabel)
  return (
    <button type="button" className={css.button} aria-label={label} title={label} onClick={openUpdates}>
      {downloadLabel === undefined ? t('release.sidebar') : label}
    </button>
  )
}
