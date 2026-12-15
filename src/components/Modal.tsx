import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { ESCAPE_LEVEL, useEscapeLayer } from '../hooks/useEscapeLayer.ts'
import { playDialogExit, springCurve } from '../lib/motion.ts'

/** How far, or how fast in px per ms, a sheet must be pulled down to close. */
const CLOSE_DISTANCE_PX = 110
const CLOSE_SPEED = 0.55

/** The grip of a bottom sheet on phones. The sheet follows the finger and springs back. */
function SheetGrip({ onClose }: { onClose: () => void }) {
  const pull = useRef<{ from: number; at: number; time: number; speed: number } | null>(null)

  function move(event: PointerEvent<HTMLDivElement>) {
    const state = pull.current
    const sheet = event.currentTarget.closest('dialog')
    if (!state || !sheet) return
    const elapsed = event.timeStamp - state.time
    if (elapsed > 0) state.speed = (event.clientY - state.at) / elapsed
    state.at = event.clientY
    state.time = event.timeStamp
    sheet.style.translate = `0 ${Math.max(0, event.clientY - state.from)}px`
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const state = pull.current
    const sheet = event.currentTarget.closest('dialog')
    pull.current = null
    if (!state || !sheet) return
    const distance = Math.max(0, state.at - state.from)
    if (event.type === 'pointerup' && (distance > CLOSE_DISTANCE_PX || (distance > 12 && state.speed > CLOSE_SPEED))) {
      onClose()
      return
    }
    sheet.style.translate = ''
    sheet.animate([{ translate: `0 ${distance}px` }, { translate: '0 0' }], {
      duration: 420,
      easing: springCurve('--spring-firm'),
    })
  }

  return (
    <div
      aria-hidden
      data-testid="sheet-grip"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        pull.current = { from: event.clientY, at: event.clientY, time: event.timeStamp, speed: 0 }
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      className="sticky top-0 z-10 -mb-5 grid h-6 touch-none place-items-center sm:hidden"
    >
      <span className="h-1.25 w-10 rounded-full bg-line-strong" />
    </div>
  )
}

/**
 * A native modal dialog: focus is trapped inside and returns to the trigger afterwards.
 * Escape closes the dialog in front, and only that.
 */
export function Modal({
  labelledBy,
  onClose,
  sheet = false,
  className = '',
  children,
}: {
  labelledBy: string
  onClose: () => void
  /** Slides up from the bottom edge on phones instead of appearing in the middle. */
  sheet?: boolean
  className?: string
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressStartedOnBackdrop = useRef(false)
  useEscapeLayer(ESCAPE_LEVEL.dialog, onClose)

  // A layout effect, because close() can only give focus back while the dialog is in the page.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (!dialog) return
      const { scrollTop } = dialog
      dialog.close()
      // Only when it is really gone, and not when React mounts it twice during development.
      queueMicrotask(() => {
        if (!dialog.isConnected) playDialogExit(dialog, scrollTop)
      })
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      // The Android back gesture arrives as cancel, or as close when it cannot be cancelled.
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={(event) => {
        if (event.currentTarget.isConnected && !event.currentTarget.open) onClose()
      }}
      // Both halves of the click must be on the backdrop. The finger that opened a sheet with a
      // long press lifts on top of it, and a text selection can end outside.
      onPointerDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressStartedOnBackdrop.current) onClose()
      }}
      className={`overflow-y-auto overscroll-contain border border-violet/30 bg-surface text-ink shadow-2xl shadow-black/60 backdrop:bg-canvas/70 backdrop:backdrop-blur-[3px] ${
        sheet
          ? 'sheet-in is-sheet mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg rounded-t-3xl sm:m-auto sm:max-w-md sm:rounded-3xl'
          : 'modal-in m-auto max-h-[calc(100dvh-1.5rem)] w-[min(30rem,calc(100vw-1.5rem))] rounded-3xl'
      } ${className}`}
    >
      {sheet && <SheetGrip onClose={onClose} />}
      {children}
    </dialog>
  )
}
