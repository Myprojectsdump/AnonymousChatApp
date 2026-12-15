import { useEffect } from 'react'

/**
 * Publishes the visible height as --app-height. Android resizes the page for the keyboard
 * (see interactive-widget in index.html), but iOS only shrinks the visual viewport, so
 * 100dvh alone would leave the message box behind the keyboard there.
 */
export function useViewportHeight(): void {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    const update = () => {
      // Pinch zoom changes the visual viewport as well and must not resize the layout.
      if (Math.abs(viewport.scale - 1) > 0.01) return
      root.style.setProperty('--app-height', `${viewport.height}px`)
      window.scrollTo(0, 0)
    }
    update()
    viewport.addEventListener('resize', update)
    return () => {
      viewport.removeEventListener('resize', update)
      root.style.removeProperty('--app-height')
    }
  }, [])
}
