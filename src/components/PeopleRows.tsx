import { Search, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { useUnread } from '../hooks/useUnread.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { ChatSession } from '../lib/chatSession.ts'
import { interestLabel } from '../lib/dailyPrompts.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { describeContent } from '../lib/messageText.ts'
import type { FriendLink, SocialState, SocialStore } from '../lib/social.ts'
import type { RecentChat } from '../lib/storage.ts'
import { formatLastSeen, formatListTime } from '../lib/time.ts'
import { toasts } from '../lib/toasts.ts'
import { Face, type ShowPerson } from './PersonFace.tsx'

/** One row: the face opens the profile, everything else opens the chat. */
const ROW =
  'flex items-center rounded-2xl transition-colors hover:bg-surface-raised has-[[aria-current]]:bg-violet/18'
const ROW_CHAT = 'flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-2xl py-2.5 pr-3 pl-2 text-left'

function UnreadCount({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="reveal-in grid h-5 min-w-5 shrink-0 place-items-center rounded-full violet-fill px-1.5 text-xs font-semibold text-white tabular-nums">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  )
}

export function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-4 first:mt-0">
      <div className="flex min-h-9 items-center justify-between gap-2 px-3">
        <h3 className="text-[0.9375rem] font-semibold">{title}</h3>
        {extra}
      </div>
      {children}
    </section>
  )
}

// -----------------------------------------------------------------------------
// The chat or search with a stranger
// -----------------------------------------------------------------------------

function StrangerRow({
  session,
  current,
  onOpen,
  onShowPerson,
}: {
  session: ChatSession
  current: boolean
  onOpen: () => void
  onShowPerson: ShowPerson
}) {
  const { status, partner, partnerOnline, partnerTyping, messages } = useStore(session)
  const unread = useUnread(session)
  const last = messages.at(-1)
  const line =
    status === 'ended'
      ? 'This chat has ended'
      : partnerTyping
        ? 'Typing...'
        : last
          ? `${last.mine ? 'You: ' : ''}${describeContent(last.content)}`
          : 'Say hello'
  return (
    <div className={ROW}>
      {partner && (
        <Face person={partner} online={partnerOnline === true} onShow={() => onShowPerson(partner, session.chatId)} />
      )}
      <button type="button" aria-current={current || undefined} onClick={onOpen} className={ROW_CHAT}>
        <span className="min-w-0 flex-1">
          <bdi className="block truncate font-semibold">{partner?.alias ?? 'Stranger'}</bdi>
          <span
            dir="auto"
            className={`mt-0.5 block truncate text-sm ${partnerTyping && status === 'active' ? 'text-cyan' : 'text-ink-muted'}`}
          >
            {line}
          </span>
        </span>
        {!current && <UnreadCount count={unread} />}
      </button>
    </div>
  )
}

/** What is going on with strangers, always in the first place. */
export function StrangerSection({
  engine,
  random,
  elsewhere,
  onNavigate,
  onShowPerson,
}: {
  engine: MatchmakingEngine
  random: ChatSession | null
  /** A friend or a past chat is on screen. */
  elsewhere: boolean
  /** Something was opened from here. */
  onNavigate?: () => void
  onShowPerson: ShowPerson
}) {
  const searching = useStore(engine).phase === 'searching'
  const goBack = () => {
    appFlow.closeOpened()
    onNavigate?.()
  }
  if (random) {
    return (
      <Section title="Stranger chat">
        <StrangerRow session={random} current={!elsewhere} onOpen={goBack} onShowPerson={onShowPerson} />
      </Section>
    )
  }
  if (searching) {
    return (
      <Section title="Stranger chat">
        <button type="button" aria-current={!elsewhere || undefined} onClick={goBack} className={`${ROW} w-full gap-3 px-3 py-2.5 text-left aria-[current]:bg-violet/18`}>
          <span aria-hidden className="relative grid size-12 shrink-0 place-items-center">
            <span className="orbit inset-0 border-t-violet border-r-cyan/50 after:hidden [animation-duration:2.5s]" />
            <Search className="size-5 text-violet-soft" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Looking for someone</span>
            <span className="mt-0.5 block truncate text-sm text-ink-muted">The chat opens by itself</span>
          </span>
        </button>
      </Section>
    )
  }
  // The lobby has this button already.
  if (!elsewhere) return null
  return (
    <div className="px-2 pt-1">
      <button
        type="button"
        onClick={() => {
          goBack()
          appFlow.search()
        }}
        className="btn-primary min-h-12! w-full"
      >
        <Search aria-hidden className="size-5" />
        Find a stranger
      </button>
    </div>
  )
}

// -----------------------------------------------------------------------------
// Requests
// -----------------------------------------------------------------------------

export function RequestRow({
  link,
  social,
  onShowPerson,
}: {
  link: FriendLink
  social: SocialStore
  onShowPerson: ShowPerson
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="reveal-in pr-3">
      <div className="flex items-center gap-2">
        <Face person={link.person} online={false} onShow={() => onShowPerson(link.person, link.originChatId)} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            <bdi>{link.person.alias}</bdi>
          </p>
          <p className="truncate text-sm text-ink-muted">Waiting for an answer</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => social.cancel(link.id))}
          className="min-h-11 shrink-0 rounded-full border border-line-strong px-4 text-sm font-semibold transition-colors hover:bg-line-strong"
        >
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 pl-4 text-sm text-rose-soft">
          {error}
        </p>
      )}
    </li>
  )
}

// -----------------------------------------------------------------------------
// Friends
// -----------------------------------------------------------------------------

export function FriendRow({
  link,
  state,
  current,
  roomy = false,
  onOpen,
  onShowPerson,
}: {
  link: FriendLink
  state: SocialState
  current: boolean
  /** On the page there is space to say when somebody was last here. */
  roomy?: boolean
  onOpen: (chatId: string) => void
  onShowPerson: ShowPerson
}) {
  const { person, dmChatId, streak } = link
  const thread = dmChatId ? state.threads.get(dmChatId) : undefined
  const unread = thread?.unread ?? 0
  const online = state.online.has(person.id)
  return (
    <li className={`${ROW} ${roomy ? 'bg-surface-raised/60' : ''}`}>
      <Face person={person} online={online} onShow={() => onShowPerson(person, dmChatId ?? link.originChatId)} />
      <button
        type="button"
        disabled={!dmChatId}
        aria-current={current || undefined}
        title={online ? `@${person.username}` : `@${person.username}. ${formatLastSeen(person.lastSeenAt)}`}
        onClick={() => dmChatId && onOpen(dmChatId)}
        className={ROW_CHAT}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <bdi className="truncate font-semibold">{person.alias}</bdi>
            {online && <span className="sr-only">, online</span>}
            {streak >= 2 && (
              <span title={`${streak} days in a row`} className="shrink-0 text-sm font-semibold text-amber tabular-nums">
                🔥 {streak}
                <span className="sr-only"> day streak</span>
              </span>
            )}
            {thread?.lastAt && (
              <span className="ml-auto shrink-0 text-xs text-ink-muted">{formatListTime(thread.lastAt)}</span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span
              dir="auto"
              className={`min-w-0 flex-1 truncate text-sm ${
                unread ? 'font-semibold text-ink' : 'text-ink-muted'
              }`}
            >
              {thread?.preview ?? 'Say hello'}
            </span>
            <UnreadCount count={current ? 0 : unread} />
          </span>
          {roomy && (
            <span className={`mt-0.5 block truncate text-xs ${online ? 'text-emerald-soft' : 'text-ink-muted'}`}>
              {online ? 'Online now' : formatLastSeen(person.lastSeenAt)}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

// -----------------------------------------------------------------------------
// Past chats
// -----------------------------------------------------------------------------

const LINK_LABELS: Partial<Record<FriendLink['status'], string>> = {
  friends: 'Friends',
  outgoing: 'Asked',
  incoming: 'Asked you',
}

export function PastRow({
  chat,
  status,
  current,
  onOpen,
  onShowPerson,
}: {
  chat: RecentChat
  status: FriendLink['status'] | undefined
  current: boolean
  onOpen: (chatId: string) => void
  onShowPerson: ShowPerson
}) {
  const { chatId, person, endedAt, endedByMe, sharedInterests } = chat
  const [busy, setBusy] = useState(false)
  const label = status && LINK_LABELS[status]

  async function add() {
    setBusy(true)
    try {
      await appFlow.addFriend(chatId)
    } catch (cause) {
      toasts.show(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className={ROW}>
      <Face person={person} online={false} onShow={() => onShowPerson(person, chatId)} />
      <button type="button" aria-current={current || undefined} onClick={() => onOpen(chatId)} className={ROW_CHAT}>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <bdi className="truncate font-semibold">{person.alias}</bdi>
            <span className="ml-auto shrink-0 text-xs text-ink-muted">{formatListTime(endedAt)}</span>
          </span>
          <span className="mt-0.5 line-clamp-2 text-sm text-ink-muted">
            {endedByMe ? 'You skipped' : 'They skipped'}
            {sharedInterests.length > 0 && `, both into ${sharedInterests.slice(0, 2).map(interestLabel).join(' and ')}`}
          </span>
        </span>
      </button>
      {label ? (
        <span className="mr-2 w-14 shrink-0 text-center text-xs text-cyan">{label}</span>
      ) : (
        (!status || status === 'none') && (
          <button
            type="button"
            aria-label={`Add ${person.alias} as a friend`}
            title="Add friend"
            disabled={busy}
            onClick={() => void add()}
            className="mr-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-cyan/35 bg-cyan/10 text-sm font-semibold text-cyan transition-colors hover:bg-cyan/20 sm:px-4"
          >
            <UserPlus aria-hidden className="size-5" />
            <span className="max-sm:hidden">Add friend</span>
          </button>
        )
      )}
    </li>
  )
}
