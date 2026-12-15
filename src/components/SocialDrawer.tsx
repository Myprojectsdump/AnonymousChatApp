import { animate, motion, useDragControls, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { ESCAPE_LEVEL, useEscapeLayer } from '../hooks/useEscapeLayer.ts'
import { DRAWER_EDGE_PX } from './shell.ts'

const MAX_WIDTH_PX = 352
const WIDTH_SHARE = 0.88

function drawerWidth(): number {
  return Math.min(window.innerWidth * WIDTH_SHARE, MAX_WIDTH_PX)
}

/**
 * The phone drawer. It follows the finger from the left edge of the screen, and can be
 * dragged shut again. The gesture listens only within the edge strip, so it can never
 * compete with Swipe-to-Escape, which in turn ignores that strip.
 */
export function SocialDrawer({
  open,
  onOpenChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const controls = useDragControls()
  const calm = useReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)
  const x = useMotionValue(-drawerWidth())
  const shade = useTransform(x, (value) => Math.max(0, 1 + value / drawerWidth()) * 0.7)
  const visibility = useTransform(x, (value) => (value <= -drawerWidth() + 0.5 ? 'hidden' : 'visible'))

  const settle = useCallback(
    (shouldOpen: boolean) => {
      void animate(
        x,
        shouldOpen ? 0 : -drawerWidth(),
        calm ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 42 },
      )
    },
    [x, calm],
  )

  useEffect(() => {
    settle(open)
    if (!open) return
    const previous = document.activeElement
    panelRef.current?.focus()
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [open, settle])

  useEffect(() => {
    const onResize = () => x.jump(open ? 0 : -drawerWidth())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open, x])

  useEffect(() => {
    if (open) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || !event.isPrimary || event.clientX > DRAWER_EDGE_PX) return
      if (document.querySelector('dialog[open]')) return
      controls.start(event)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [open, controls])

  useEscapeLayer(ESCAPE_LEVEL.drawer, () => onOpenChange(false), open)

  return (
    <>
      <motion.div
        aria-hidden
        onClick={() => onOpenChange(false)}
        style={{ opacity: shade, visibility }}
        className={`fixed inset-0 z-30 touch-none bg-black ${open ? '' : 'pointer-events-none'}`}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Friends, requests and history"
        tabIndex={-1}
        inert={!open}
        drag="x"
        dragControls={controls}
        dragListener={false}
        dragDirectionLock
        dragConstraints={{ left: -drawerWidth(), right: 0 }}
        dragElastic={0}
        dragMomentum={false}
        style={{ x, visibility, width: drawerWidth() }}
        onPointerDown={(event) => {
          if (open && event.pointerType !== 'mouse' && event.isPrimary) controls.start(event)
        }}
        onDragEnd={(_event, info) => {
          // Where the panel would glide to, judged from its speed.
          const shouldOpen = x.get() + info.velocity.x * 0.12 > -drawerWidth() / 2
          settle(shouldOpen)
          if (shouldOpen !== open) onOpenChange(shouldOpen)
        }}
        className="fixed inset-y-0 left-0 z-40 touch-pan-y border-r border-line bg-surface shadow-2xl shadow-black/60 outline-none"
      >
        {children}
      </motion.div>
    </>
  )
}
