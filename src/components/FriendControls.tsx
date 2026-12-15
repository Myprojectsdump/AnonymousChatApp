import { ArrowRight, Check, ThumbsUp, UserPlus, UserRoundCheck, UserRoundX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { useUnread } from '../hooks/useUnread.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { ChatSession } from '../lib/chatSession.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { giveKarma, hasGivenKarma, type FriendLink } from '../lib/social.ts'
import { avoidPerson } from '../lib/standing.ts'
import { toasts } from '../lib/toasts.ts'

function explain(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Null while nobody has asked, or after a request was withdrawn or a friend removed. */
function canAsk(link: FriendLink | null): boolean {
  return !link || link.status === 'none'
}

export function AddFriendButton({
  chatId,
  alias,
  link,
  large = false,
}: {
  chatId: string
  alias: string
  link: FriendLink | null
  large?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const size = large ? 'btn-primary w-full' : 'flex h-11 shrink-0 items-center gap-1.5 rounded-full text-sm font-semibold max-sm:w-11 max-sm:justify-center sm:px-3.5'

  if (link?.status === 'outgoing' || link?.status === 'refused') {
    return (
      <p className={`${size} ${large ? 'bg-surface-raised! bg-none! text-ink-muted! shadow-none!' : 'text-ink-muted'}`}>
        <UserRoundCheck aria-hidden className="size-5 shrink-0" />
        <span className={large ? 'truncate' : 'max-sm:sr-only'}>{link.status === 'outgoing' ? 'Request Sent' : 'Declined'}</span>
      </p>
    )
  }
  if (!canAsk(link)) return null

  async function ask() {
    setBusy(true)
    try {
      await appFlow.addFriend(chatId)
    } catch (cause) {
      toasts.show(explain(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`Add ${alias} as a friend`}
      onClick={() => void ask()}
      className={`${size} ${large ? '' : 'border border-cyan/35 bg-cyan/10 text-cyan transition-colors hover:bg-cyan/20'}`}
    >
      <UserPlus aria-hidden className="size-5 shrink-0" />
      <span className={large ? 'truncate' : 'max-sm:hidden'}>{large ? 'Send friend request' : 'Add friend'}</span>
    </button>
  )
}

/** Under an ended chat. Softer than a block: no reason needed, nobody is told. */
export function AvoidButton({ chatId, alias }: { chatId: string; alias: string }) {
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  async function avoid() {
    setPhase('saving')
    try {
      await avoidPerson(chatId)
      setPhase('saved')
    } catch (cause) {
      setPhase('idle')
      toasts.show(explain(cause))
    }
  }
  if (phase === 'saved') {
    return (
      <p role="status" className="mt-1 flex min-h-11 items-center justify-center gap-1.5 text-sm text-emerald-soft">
        <Check aria-hidden className="size-4" />
        You will not be matched with <bdi className="max-w-40 truncate">{alias}</bdi> again
      </p>
    )
  }
  return (
    <button
      type="button"
      disabled={phase === 'saving'}
      onClick={() => void avoid()}
      className="btn-quiet mx-auto mt-1 min-h-11! text-sm"
    >
      <UserRoundX aria-hidden className="size-4" />
      Don’t match us again
    </button>
  )
}

// -----------------------------------------------------------------------------
// Karma
// -----------------------------------------------------------------------------

export function KarmaButton({ chatId }: { chatId: string }) {
  const [phase, setPhase] = useState<'checking' | 'ready' | 'sending' | 'sent'>('checking')

  useEffect(() => {
    let cancelled = false
    hasGivenKarma(chatId).then(
      (given) => !cancelled && setPhase(given ? 'sent' : 'ready'),
      () => !cancelled && setPhase('ready'), // The server counts only one vote in any case.
    )
    return () => {
      cancelled = true
    }
  }, [chatId])

  async function give() {
    setPhase('sending')
    try {
      await giveKarma(chatId)
      setPhase('sent')
    } catch (cause) {
      setPhase('ready')
      toasts.show(explain(cause))
    }
  }

  return (
    <button
      type="button"
      disabled={phase !== 'ready'}
      onClick={() => void give()}
      title="Helps them find better matches"
      className={`mx-auto flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors ${
        phase === 'sent'
          ? 'bg-amber/15 text-amber'
          : 'border border-violet/50 bg-violet-deep enabled:hover:bg-violet-strong'
      }`}
    >
      {phase === 'sent' ? (
        'Karma sent! ✨'
      ) : (
        <>
          <ThumbsUp aria-hidden className="size-4 text-amber" />
          Good Talker
        </>
      )}
    </button>
  )
}

// -----------------------------------------------------------------------------
// Way back to the random chat
// -----------------------------------------------------------------------------

function ReturnLink({ text, count = 0 }: { text: string; count?: number }) {
  return (
    <button
      type="button"
      onClick={appFlow.closeOpened}
      className="reveal-in mb-2.5 flex min-h-11 w-full items-center gap-2 violet-fill rounded-full px-4 text-left text-sm font-semibold"
    >
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {count > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-strong px-1.5 text-xs text-white tabular-nums">
          {count}
          <span className="sr-only"> new</span>
        </span>
      )}
      <ArrowRight aria-hidden className="size-4 shrink-0" />
    </button>
  )
}

function RandomChatLink({ session }: { session: ChatSession }) {
  const { status, partner } = useStore(session)
  const count = useUnread(session)
  const name = partner?.alias ?? 'a stranger'
  return (
    <ReturnLink
      count={count}
      text={status === 'active' ? `Return to Active Random Chat with ${name}` : `Your chat with ${name} has ended`}
    />
  )
}

function SearchLink({ engine }: { engine: MatchmakingEngine }) {
  const search = useStore(engine)
  return search.phase === 'searching' ? <ReturnLink text="Still looking for a stranger for you" /> : null
}

/** On top of a friend DM or past chat: what is going on underneath. */
export function ReturnBar({ random, engine }: { random: ChatSession | null; engine: MatchmakingEngine }) {
  return random ? <RandomChatLink session={random} /> : <SearchLink engine={engine} />
}
