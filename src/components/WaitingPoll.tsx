import { useStore } from '../hooks/useStore.ts'
import { dailyPoll, type PollChoice } from '../lib/dailyPoll.ts'
import { promptAt } from '../lib/dailyPrompts.ts'
import { vibrate } from '../lib/preferences.ts'

/** Today's small poll, for the time in the queue. It only talks to its own store. */
export function WaitingPoll() {
  const { day, counts, mine, failed } = useStore(dailyPoll)
  const { poll, options } = promptAt(Date.parse(day))
  const total = counts[0] + counts[1]
  const first = total === 0 ? 50 : Math.round((counts[0] / total) * 100)
  const shares = [first, 100 - first] as const

  return (
    <section
      aria-labelledby="poll-title"
      className="reveal-in w-full max-w-sm rounded-2xl border border-line bg-surface/90 p-3"
    >
      <div className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
        <h2>While You Wait</h2>
        {mine !== null && (
          <p className="tabular-nums">
            {total} {total === 1 ? 'vote' : 'votes'} today
          </p>
        )}
      </div>
      <p id="poll-title" className="mt-0.5 font-semibold">
        {poll}
      </p>
      <div role="group" aria-labelledby="poll-title" className="mt-2 grid grid-cols-2 gap-2">
        {([0, 1] as const satisfies readonly PollChoice[]).map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={mine === choice}
            onClick={() => {
              vibrate(8)
              void dailyPoll.vote(choice)
            }}
            className={`relative isolate flex min-h-12 items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-1.5 text-left text-sm leading-tight ${
              mine === choice ? 'border-cyan/70' : 'border-line-strong hover:border-violet'
            }`}
          >
            <span
              aria-hidden
              style={{ scale: `${mine === null ? 0 : shares[choice] / 100} 1` }}
              className={`absolute inset-0 -z-10 origin-left transition-[scale] duration-700 ease-out motion-reduce:transition-none ${
                mine === choice ? 'bg-cyan/25' : 'bg-violet/25'
              }`}
            />
            <span className="min-w-0 text-balance">{options[choice]}</span>
            {mine !== null && <span className="font-semibold tabular-nums">{shares[choice]}%</span>}
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-xs text-rose-soft">
          Your vote was not saved. Please try again.
        </p>
      )}
    </section>
  )
}
