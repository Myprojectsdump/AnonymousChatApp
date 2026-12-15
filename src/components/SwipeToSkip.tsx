import { ChevronsRight } from 'lucide-react'
import {
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'framer-motion'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { vibrate } from '../lib/preferences.ts'
import { DRAWER_EDGE_PX } from './shell.ts'

/** Finger travel needed to arm the skip, as a share of the width, with a limit for tablets. */
const THRESHOLD_SHARE = 0.45
const MAX_THRESHOLD_PX = 220
/** How far the chat follows the finger. Less than 1 feels like pulling against a spring. */
const ELASTICITY = 0.55

/** Disabled buttons, such as the answers of a finished game, do not count as controls. */
const INTERACTIVE = 'button:enabled, a, input, textarea, select, label, [role="button"], [contenteditable]'

/**
 * Touch gesture: drag the chat to the left, past the threshold, and let go to skip.
 *
 * The gesture must start horizontally, away from any control, and outside the strip at the
 * left edge that opens the drawer. Vertical movement stays with
 * the browser's own scrolling, which then cancels the drag.
 */
export function SwipeToSkip({
  enabled,
  onSkip,
  children,
}: {
  enabled: boolean
  onSkip: () => void
  children: ReactNode
}) {
  const areaRef = useRef<HTMLDivElement>(null)
  const controls = useDragControls()
  const calm = useReducedMotion()
  const x = useMotionValue(0)
  const threshold = useRef(MAX_THRESHOLD_PX)
  const hasBuzzed = useRef(false)
  const armedRef = useRef(false)
  const [armed, setArmed] = useState(false)
  const [dragging, setDragging] = useState(false)

  const progress = useTransform(x, (value) => Math.min(1, Math.max(0, -value / (threshold.current * ELASTICITY))))
  const hintOpacity = useTransform(progress, [0.06, 0.3], [0, 1])
  // The slanted panel follows the finger in from the right edge.
  const hintX = useTransform(progress, (value) => `${Math.round((1 - value) * 70)}%`)

  function setArmedState(next: boolean) {
    armedRef.current = next
    setArmed(next)
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || event.pointerType === 'mouse' || !event.isPrimary) return
    if (event.clientX <= DRAWER_EDGE_PX) return
    if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return
    const width = areaRef.current?.clientWidth ?? window.innerWidth
    threshold.current = Math.min(width * THRESHOLD_SHARE, MAX_THRESHOLD_PX)
    hasBuzzed.current = false
    controls.start(event)
  }

  function handleDrag(_event: unknown, info: PanInfo) {
    const past = info.offset.x <= -threshold.current && Math.abs(info.offset.x) > Math.abs(info.offset.y)
    if (past && !hasBuzzed.current) {
      hasBuzzed.current = true
      vibrate(18)
    }
    if (past !== armedRef.current) setArmedState(past)
  }

  function handleDragEnd(event: globalThis.MouseEvent | TouchEvent | globalThis.PointerEvent) {
    const released = event.type !== 'pointercancel'
    const skip = armedRef.current && released && enabled
    setDragging(false)
    setArmedState(false)
    if (skip) onSkip()
  }

  return (
    <div ref={areaRef} className="relative flex min-h-0 flex-1 flex-col overflow-clip">
      {/* What the moving chat uncovers. */}
      <div
        aria-hidden
        className={`absolute inset-y-0 right-0 w-2/3 transition-colors duration-150 ${
          armed ? 'bg-rose-strong' : 'bg-surface-raised'
        } ${dragging ? '' : 'invisible'}`}
      />
      <motion.div
        drag="x"
        dragListener={false}
        dragControls={controls}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: ELASTICITY, right: 0 }}
        dragMomentum={false}
        dragTransition={{ bounceStiffness: calm ? 10_000 : 520, bounceDamping: calm ? 200 : 36 }}
        style={{ x }}
        onPointerDown={handlePointerDown}
        onDragStart={() => setDragging(true)}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        className="relative flex min-h-0 flex-1 touch-pan-y touch-pinch-zoom flex-col bg-canvas"
      >
        {children}
      </motion.div>
      <motion.div
        aria-hidden
        data-testid="swipe-hint"
        style={{ opacity: hintOpacity, x: hintX }}
        className={`pointer-events-none absolute inset-y-0 right-0 z-20 grid w-[46%] max-w-60 place-content-center justify-items-center gap-2 pr-3 pl-10 text-center font-display text-lg leading-tight font-semibold text-white transition-colors duration-150 [clip-path:polygon(26%_0,100%_0,100%_100%,0_100%)] ${
          armed ? 'bg-rose-strong' : 'bg-violet-deep'
        }`}
      >
        <ChevronsRight className={`size-10 transition-transform duration-150 ${armed ? 'scale-125' : ''}`} />
        <p>{armed ? 'Release for Next Stranger!' : 'Swipe to Skip'}</p>
      </motion.div>
    </div>
  )
}
