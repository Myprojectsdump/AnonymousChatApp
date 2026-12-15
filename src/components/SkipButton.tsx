import { SkipForward } from 'lucide-react'
import { CONFIRM_SKIP_MS, type SkipControl } from '../hooks/useConfirmedSkip.ts'

export function SkipLabel({ phase, idle }: { phase: SkipControl['phase']; idle: string }) {
  if (phase === 'idle') return idle
  if (phase === 'skipping') return 'Skipping'
  return (
    <>
      <svg viewBox="0 0 20 20" aria-hidden className="size-4 -rotate-90">
        <circle cx="10" cy="10" r="8" fill="none" stroke="white" strokeOpacity=".3" strokeWidth="3" />
        <circle
          cx="10"
          cy="10"
          r="8"
          fill="none"
          stroke="white"
          strokeWidth="3"
          pathLength={1}
          className="countdown-ring"
          style={{ animationDuration: `${CONFIRM_SKIP_MS}ms` }}
        />
      </svg>
      <span>
        Really?<span className="pointer-coarse:hidden"> (Esc)</span>
      </span>
    </>
  )
}

/** Beside the message box. It asks once more, and only the second press skips. */
export function SkipButton({ skip }: { skip: SkipControl }) {
  const idle = skip.phase === 'idle'
  return (
    <button
      type="button"
      onClick={skip.advance}
      // Keeps the phone keyboard open when Skip is tapped.
      onPointerDown={(event) => event.preventDefault()}
      disabled={skip.phase === 'skipping'}
      title="Or press Esc twice"
      className={`mb-px flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
        idle ? 'border-violet/50 bg-violet-deep/60 hover:bg-violet-strong' : 'reveal-in border-transparent bg-rose-strong text-white'
      }`}
    >
      {idle && <SkipForward aria-hidden className="size-4" />}
      <SkipLabel phase={skip.phase} idle="Skip" />
    </button>
  )
}
