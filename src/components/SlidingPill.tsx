import { useEffect, useLayoutEffect, useRef } from 'react'

/**
 * The highlight behind the chosen option. It slides to the new place with a small spring.
 * Put it first inside a group of `.segment` elements. It finds the chosen one by itself.
 */
export function SlidingPill() {
  const ref = useRef<HTMLSpanElement>(null)

  // After every render of the group, because that is when the choice can have changed.
  useLayoutEffect(() => place(ref.current, true))

  useEffect(() => {
    const group = ref.current?.parentElement
    if (!group) return
    const observer = new ResizeObserver(() => place(ref.current, false))
    observer.observe(group)
    return () => observer.disconnect()
  }, [])

  return <span ref={ref} aria-hidden className="sliding-pill" />
}

function place(pill: HTMLSpanElement | null, animated: boolean): void {
  const chosen = pill?.parentElement?.querySelector<HTMLElement>(
    '.segment[aria-pressed="true"], .segment:has(input:checked)',
  )
  if (!pill) return
  if (!chosen || chosen.offsetWidth === 0) {
    pill.style.opacity = '0'
    return
  }
  // The first time, it simply is there. A resize must not make it wobble either.
  const first = pill.style.width === '' || pill.style.opacity === '0'
  pill.style.transitionDuration = animated && !first ? '' : '0s'
  pill.style.opacity = '1'
  pill.style.width = `${chosen.offsetWidth}px`
  pill.style.height = `${chosen.offsetHeight}px`
  pill.style.translate = `${chosen.offsetLeft}px ${chosen.offsetTop}px`
}
