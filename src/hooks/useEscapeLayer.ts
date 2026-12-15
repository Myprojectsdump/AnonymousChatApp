import { useEffect, useRef } from 'react'

/** Higher numbers are in front. Within one level, whatever opened last is in front. */
export const ESCAPE_LEVEL = { chat: 0, drawer: 1, dialog: 2 } as const

type Layer = { level: number; run: () => void }

const layers: Layer[] = []

function handleKeyDown(event: KeyboardEvent): void {
  // A held key must not count as a second press, and Escape also closes IME popups.
  if (event.key !== 'Escape' || event.repeat || event.isComposing) return
  const front = layers.reduce<Layer | undefined>(
    (best, layer) => (best && best.level > layer.level ? best : layer),
    undefined,
  )
  if (!front) return
  event.preventDefault()
  front.run()
}

/** One Escape press closes exactly one thing: the one in front. */
export function useEscapeLayer(level: number, onEscape: () => void, enabled = true): void {
  const latest = useRef(onEscape)
  useEffect(() => {
    latest.current = onEscape
  })
  useEffect(() => {
    if (!enabled) return
    const layer: Layer = { level, run: () => latest.current() }
    if (layers.length === 0) window.addEventListener('keydown', handleKeyDown)
    layers.push(layer)
    return () => {
      layers.splice(layers.indexOf(layer), 1)
      if (layers.length === 0) window.removeEventListener('keydown', handleKeyDown)
    }
  }, [level, enabled])
}
