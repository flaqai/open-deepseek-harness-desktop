import { EventEmitter } from 'node:events'
import { expect, it, vi } from 'vitest'
import type { DesktopWindowSurface } from '../src/desktop-window-surface.ts'
import { coverStartup } from '../src/startup-cover.ts'

vi.mock('electron', () => ({
  ImageView: class {
    setBounds = vi.fn()
    setImage = vi.fn()
  },
}))

function fixture(split: boolean) {
  const contentView = { addChildView: vi.fn(), removeChildView: vi.fn() }
  const window = Object.assign(new EventEmitter(), {
    isVisible: () => true, isMinimized: () => false, isDestroyed: () => false,
    contentView, getContentSize: () => [1000, 800],
  })
  const renderer = Object.assign(new EventEmitter(), {
    capturePage: async () => ({ isEmpty: () => false }),
  })
  return { window, renderer, split }
}

it.each([true, false])('keeps the startup cover inside the content area and removes its listeners (split=%s)', async (split) => {
  const surface = fixture(split)
  const remove = await coverStartup(surface as unknown as DesktopWindowSurface, () => true)
  const { window, renderer } = surface
  const cover = window.contentView.addChildView.mock.calls[0]?.[0] as { setBounds: ReturnType<typeof vi.fn> }
  expect(cover.setBounds).toHaveBeenCalledWith({ x: 0, y: split ? 36 : 0, width: 1000, height: split ? 764 : 800 })
  const preventDefault = vi.fn()
  renderer.emit('before-input-event', { preventDefault })
  expect(preventDefault).toHaveBeenCalledOnce()
  remove?.()
  expect(window.contentView.removeChildView).toHaveBeenCalledWith(cover)
  expect(window.listenerCount('resize')).toBe(0)
  expect(renderer.listenerCount('before-input-event')).toBe(0)
})

it('does not cover a newer startup or recovery page after a late capture', async () => {
  const surface = fixture(true)
  expect(await coverStartup(surface as unknown as DesktopWindowSurface, () => false)).toBeUndefined()
  expect(surface.window.contentView.addChildView).not.toHaveBeenCalled()
})
