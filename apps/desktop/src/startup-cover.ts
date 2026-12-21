import { ImageView } from 'electron'
import type { DesktopWindowSurface } from './desktop-window-surface.ts'
import { harnessContentBounds } from './window-frame.ts'

/** Keep the last local startup frame visible while the real client validates. */
export async function coverStartup(surface: DesktopWindowSurface, current: () => boolean): Promise<(() => void) | undefined> {
  const { window, renderer } = surface
  if (!window.isVisible() || window.isMinimized()) return
  const timeout = Promise.withResolvers<undefined>()
  const timer = setTimeout(() => { timeout.resolve(undefined) }, 300)
  try {
    const image = await Promise.race([renderer.capturePage(), timeout.promise])
    if (!current() || !image || image.isEmpty()) return
    const cover = new ImageView()
    cover.setImage(image)
    const resize = (): void => {
      const [width, height] = window.getContentSize()
      cover.setBounds(harnessContentBounds(width ?? 0, height ?? 0, surface.split ? undefined : 0))
    }
    resize()
    window.contentView.addChildView(cover)
    window.on('resize', resize)
    const block = (event: Electron.Event): void => { event.preventDefault() }
    renderer.on('before-input-event', block)
    return () => {
      renderer.removeListener('before-input-event', block)
      window.removeListener('resize', resize)
      if (!window.isDestroyed()) window.contentView.removeChildView(cover)
    }
  } finally {
    clearTimeout(timer)
  }
}
