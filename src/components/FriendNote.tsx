import { PartyPopper, Send, Undo2, UserRoundX, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { appFlow } from '../lib/appFlow.ts'
import type { FriendEvent, FriendStep } from '../lib/friendLog.ts'
import type { FriendLink, SocialStore } from '../lib/social.ts'
import { toasts } from '../lib/toasts.ts'
import { LoveLetter } from './art/Pals.tsx'

const ICONS: Record<FriendStep, LucideIcon> = {
  sent: Send,
  received: Send,
  friends: PartyPopper,
  refused: UserRoundX,
  declined: UserRoundX,
  withdrawn: Undo2,
  taken_back: Undo2,
}

function describe(step: FriendStep, name: string, waiting: boolean): string {
  switch (step) {
    case 'sent':
      return `You sent ${name} a friend request${waiting ? '. Waiting for an answer.' : ''}`
    case 'received':
      return `${name} sent you a friend request`
    case 'friends':
      return `You and ${name} are friends now. This chat stays in Chats.`
    case 'refused':
      return `${name} declined your friend request`
    case 'declined':
      return `You declined ${name}’s friend request`
    case 'withdrawn':
      return 'You took back your friend request'
    case 'taken_back':
      return `${name} took back the friend request`
  }
}

/** The request itself, with its two answers, as long as it is open. */
function OpenRequest({ link, social }: { link: FriendLink; social: SocialStore }) {
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
    } catch (cause) {
      toasts.show(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      aria-label="Friend request"
      className="reveal-in mx-auto w-full max-w-xs rounded-2xl border border-violet/45 bg-surface p-3"
    >
      <div className="flex items-center gap-2.5">
        <LoveLetter className="h-11 shrink-0" />
        <p className="min-w-0 leading-snug wrap-anywhere">
          <bdi className="font-semibold">{link.person.alias}</bdi> wants to be friends
        </p>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-sm">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => social.decline(link.id))}
          className="btn-secondary min-h-11! rounded-xl!"
        >
          Decline
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => appFlow.acceptRequest(link.id))}
          className="btn-primary min-h-11! rounded-xl!"
        >
          Accept
        </button>
      </div>
    </section>
  )
}

/** One step on the way to a friendship, shown between the messages at the time it happened. */
export function FriendNote({
  event,
  latest,
  link,
  social,
}: {
  event: FriendEvent
  /** Nothing has happened since, so a request may still be open. */
  latest: boolean
  link: FriendLink
  social: SocialStore
}) {
  if (latest && link.status === 'incoming') return <OpenRequest link={link} social={social} />
  const Icon = ICONS[event.step]
  const good = event.step === 'friends'
  return (
    <p
      role="status"
      className={`reveal-in mx-auto flex w-fit max-w-sm items-center gap-2 rounded-2xl border px-3 py-1.5 text-sm ${
        good ? 'border-emerald/40 bg-emerald/12 text-emerald-soft' : 'border-line bg-surface text-ink-muted'
      }`}
    >
      <Icon aria-hidden className={`size-4 shrink-0 ${good ? '' : 'text-violet-text'}`} />
      <span dir="auto" className="min-w-0 wrap-anywhere">
        {describe(event.step, link.person.alias, latest && link.status === 'outgoing')}
      </span>
    </p>
  )
}
