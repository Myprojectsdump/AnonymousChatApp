import { Moon, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { alerts } from '../lib/alerts.ts'
import { toasts } from '../lib/toasts.ts'

const WELCOME_BACK_MS = 6_000

async function alertMe() {
  await alerts.turnOn()
  const { status, problem } = alerts.getSnapshot()
  if (problem) toasts.show(problem)
  else if (status === 'on') toasts.show('Message alerts are on. You can change that in Settings.')
  else if (status === 'blocked') toasts.show('Your browser blocks alerts for this site. You can allow them in its settings.')
}

/**
 * A quiet line under the messages while the other person is away, and for a moment when they
 * return. `online` is null while nobody can tell, such as without a connection of our own.
 */
export function PresenceNote({ name, online }: { name: string; online: boolean | null }) {
  const { status } = useStore(alerts)
  const [known, setKnown] = useState(online)
  const [returned, setReturned] = useState(false)
  if (online !== null && online !== known) {
    setKnown(online)
    setReturned(online && known === false)
  }

  useEffect(() => {
    if (!returned) return
    const timer = setTimeout(() => setReturned(false), WELCOME_BACK_MS)
    return () => clearTimeout(timer)
  }, [returned])

  if (online === false) {
    return (
      <p
        key="away"
        role="status"
        className="rise-in mx-auto mt-3 flex w-fit max-w-md items-center gap-2 rounded-2xl bg-surface px-3 py-1.5 text-sm text-ink-muted"
      >
        <Moon aria-hidden className="size-4.5 shrink-0 text-violet-soft" />
        <span className="min-w-0 flex-1">
          <bdi className="font-semibold text-ink">{name}</bdi> is offline. They will see your messages when they come back.
        </span>
        {status === 'off' && (
          <button
            type="button"
            onClick={() => void alertMe()}
            className="tap shrink-0 rounded-full bg-violet/20 px-3 py-1.5 font-semibold text-violet-soft hover:bg-violet/35"
          >
            Alert me
          </button>
        )}
      </p>
    )
  }
  if (!returned) return null
  return (
    <p
      key="back"
      role="status"
      className="reveal-in mx-auto mt-3 flex items-center gap-2 rounded-full bg-emerald/15 px-3 py-1.5 text-sm text-emerald-soft"
    >
      <Sparkles aria-hidden className="size-4.5 shrink-0" />
      <span>
        <bdi className="font-semibold">{name}</bdi> is back online
      </span>
    </p>
  )
}
