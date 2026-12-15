import { useCallback, useEffect, useState } from 'react'

export const CONFIRM_SKIP_MS = 3_000

/** Two-step skip for the button and the Escape key; one step for a completed swipe. */
export function useConfirmedSkip(enabled: boolean, skip: () => Promise<void>) {
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'skipping'>('idle')
  const [error, setError] = useState<string | null>(null)

  const skipNow = useCallback(() => {
    if (!enabled || phase === 'skipping') return
    setError(null)
    setPhase('skipping')
    skip().catch((cause: unknown) => {
      setPhase('idle')
      setError(cause instanceof Error ? cause.message : String(cause))
    })
  }, [enabled, phase, skip])

  const advance = useCallback(() => {
    if (!enabled) return
    if (phase === 'confirm') {
      skipNow()
    } else if (phase === 'idle') {
      setError(null)
      setPhase('confirm')
    }
  }, [enabled, phase, skipNow])

  useEffect(() => {
    if (phase !== 'confirm') return
    const timer = setTimeout(() => setPhase('idle'), CONFIRM_SKIP_MS)
    return () => clearTimeout(timer)
  }, [phase])

  return { phase, error, advance, skipNow }
}

export type SkipControl = ReturnType<typeof useConfirmedSkip>
