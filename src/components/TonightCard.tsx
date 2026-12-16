import { MoonStar } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatWait, peakAt, promptAt } from '../lib/dailyPrompts.ts'

const CLOCK_MS = 20_000

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** The time, often enough for a countdown in minutes. Also right after the tab was hidden. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, CLOCK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

function PeakPill({ now }: { now: number }) {
  const peak = peakAt(now)
  return (
    <p
      title={peak.live ? `Until ${clock.format(peak.until)}` : `Starts at ${clock.format(peak.next)}`}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none ${
        peak.live ? 'bg-emerald/15 font-semibold text-emerald-soft' : 'bg-canvas/60 text-ink-muted'
      }`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${peak.live ? 'bg-emerald' : 'bg-line-strong'}`} />
      {peak.live ? 'Peak Night Owls window live' : `Next Peak Drop in ${formatWait(peak.next - now)}`}
    </p>
  )
}

/** The question of the day, and one button that searches for others who want to talk about it. */
export function TonightCard({ onMatch }: { onMatch: () => void }) {
  const now = useNow()
  return (
    <section
      aria-labelledby="tonight-title"
      className="rise-in rounded-3xl border border-violet/35 bg-linear-to-br from-violet-deep/70 to-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h2 id="tonight-title" className="flex items-center gap-2 font-display font-semibold text-amber">
          <MoonStar aria-hidden className="size-4.5" />
          Tonight’s Vibe
        </h2>
        <PeakPill now={now} />
      </div>
      <p className="mt-2 font-display text-lg leading-snug font-semibold text-balance">{promptAt(now).question}</p>
      <button type="button" onClick={onMatch} className="btn-secondary mt-3 min-h-11! w-full">
        Match on Tonight’s Topic
      </button>
    </section>
  )
}
