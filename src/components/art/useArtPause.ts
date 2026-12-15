import { useEffect, useRef } from 'react'

/** Pauses an artwork's CSS animations while it is scrolled out of view. */
export function useArtPause() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    const observer = new IntersectionObserver(([entry]) => {
      svg.toggleAttribute('data-paused', !entry?.isIntersecting)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  return ref
}
