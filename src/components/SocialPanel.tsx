import { Search, Settings, UserPlus, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { useUnread } from '../hooks/useUnread.ts'
import type { AppState } from '../lib/appFlow.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { ChatSession } from '../lib/chatSession.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { describeContent } from '../lib/messageText.ts'
import {
  listFriends,
  listRequests,
  type FriendLink,
  type SocialState,
  type SocialStore,
} from '../lib/social.ts'
import type { DeviceProfile, RecentChat } from '../lib/storage.ts'
import { formatLastSeen, formatListTime } from '../lib/time.ts'
import { toasts } from '../lib/toasts.ts'
import { BoxCat, MusicCat } from './art/Pals.tsx'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { Face, type ShowPerson } from './PersonFace.tsx'

/** Longer lists wait behind a button, so the past chats are never far down. */
const FRIENDS_AT_FIRST = 8
const PAST_AT_FIRST = 5
/** A cat keeps short lists company and makes way for long ones. */
const ROOM_FOR_CAT = 5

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

function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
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

function ShowAll({ total, what, onClick }: { total: number; what: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-quiet min-h-11! w-full text-sm">
      Show all {total} {what}
    </button>
  )
}

/** Case and a leading @ do not matter. */
function matches(query: string, ...names: string[]): boolean {
  return names.some((name) => name.toLowerCase().includes(query))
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
function StrangerSection({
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
  onNavigate: () => void
  onShowPerson: ShowPerson
}) {
  const searching = useStore(engine).phase === 'searching'
  const goBack = () => {
    appFlow.closeOpened()
    onNavigate()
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

function RequestRow({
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

function FriendRow({
  link,
  state,
  current,
  onOpen,
  onShowPerson,
}: {
  link: FriendLink
  state: SocialState
  current: boolean
  onOpen: (chatId: string) => void
  onShowPerson: ShowPerson
}) {
  const { person, dmChatId, streak } = link
  const thread = dmChatId ? state.threads.get(dmChatId) : undefined
  const unread = thread?.unread ?? 0
  const online = state.online.has(person.id)
  return (
    <li className={ROW}>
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

function PastRow({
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
          <span className="mt-0.5 block truncate text-sm text-ink-muted">
            {endedByMe ? 'You skipped' : 'They skipped'}
            {sharedInterests.length > 0 && `, both into ${sharedInterests.slice(0, 2).join(' and ')}`}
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
            className="mr-2 grid size-11 shrink-0 place-items-center rounded-full border border-cyan/35 bg-cyan/10 text-cyan transition-colors hover:bg-cyan/20"
          >
            <UserPlus aria-hidden className="size-5" />
          </button>
        )
      )}
    </li>
  )
}

// -----------------------------------------------------------------------------
// Panel
// -----------------------------------------------------------------------------

/**
 * Everything inside the phone drawer and the desktop sidebar: one list of all chats, from the
 * stranger of the moment down to the past ones, so nothing has to be looked for behind a tab.
 */
export function SocialPanel({
  social,
  engine,
  profile,
  random,
  opened,
  onClose,
  onNavigate,
  onShowPerson,
  onOpenSettings,
}: {
  social: SocialStore
  engine: MatchmakingEngine
  profile: DeviceProfile
  random: AppState['random']
  opened: AppState['opened']
  onClose: () => void
  /** A chat was opened from here. The phone drawer closes then. */
  onNavigate: () => void
  onShowPerson: ShowPerson
  onOpenSettings: () => void
}) {
  const state = useStore(social)
  const [search, setSearch] = useState('')
  const [onlineOnly, setOnlineOnly] = useState(false)
  const [allFriends, setAllFriends] = useState(false)
  const [allPast, setAllPast] = useState(false)
  useEffect(() => void social.refreshRecent(), [social])

  const currentChatId = opened?.session.chatId ?? null
  const query = search.trim().replace(/^@/, '').toLowerCase()
  const friends = listFriends(state)
  const requests = listRequests(state, 'outgoing')
  const onlineCount = friends.filter((link) => state.online.has(link.person.id)).length
  const filtering = onlineOnly && onlineCount > 0

  const foundFriends = friends.filter(
    ({ person }) =>
      matches(query, person.alias, person.username) && (!filtering || state.online.has(person.id)),
  )
  const foundPast = state.recent.filter(({ person }) => matches(query, person.alias))
  const shownFriends = query || allFriends ? foundFriends : foundFriends.slice(0, FRIENDS_AT_FIRST)
  const shownPast = query || allPast ? foundPast : foundPast.slice(0, PAST_AT_FIRST)
  const hasPeople = friends.length + state.recent.length > 0

  const openFriend = (chatId: string) => {
    appFlow.openFriend(chatId)
    onNavigate()
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 pt-[max(0.75rem,env(safe-area-inset-top))] pr-3 pl-5">
        <h2 className="flex-1 font-display text-xl font-semibold">Chats</h2>
        <button type="button" aria-label="Close friends" title="Hide this list" onClick={onClose} className="btn-icon size-11!">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {hasPeople && (
        <label className="text-box mx-3 mt-1 mb-1 flex min-h-11 items-center gap-2 rounded-2xl px-3 focus-within:outline-2 focus-within:outline-cyan">
          <Search aria-hidden className="size-4 shrink-0 text-ink-muted" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search people"
            aria-label="Search people"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-muted sm:text-sm"
          />
        </label>
      )}

      <div className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overscroll-contain px-2 pt-2 pb-3">
        {state.problem && (
          <p role="alert" className="mx-2 mb-2 text-sm text-rose-soft">
            {state.problem}
          </p>
        )}
        {!query && (
          <StrangerSection engine={engine} random={random} elsewhere={opened !== null} onNavigate={onNavigate} onShowPerson={onShowPerson} />
        )}
        {!query && requests.length > 0 && (
          <Section title="Requests you sent">
            <ul>
              {requests.map((link) => (
                <RequestRow key={link.id} link={link} social={social} onShowPerson={onShowPerson} />
              ))}
            </ul>
          </Section>
        )}

        {foundFriends.length > 0 && (
          <Section
            title="Friends"
            extra={
              onlineCount > 0 && (
                <button
                  type="button"
                  aria-pressed={filtering}
                  title={filtering ? 'Show everyone' : 'Show only who is online'}
                  onClick={() => setOnlineOnly(!filtering)}
                  className="tap flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-emerald-soft transition-colors hover:bg-emerald/12 aria-pressed:bg-emerald/18"
                >
                  <span aria-hidden className="size-2 rounded-full bg-emerald" />
                  {onlineCount} online
                </button>
              )
            }
          >
            <ul aria-label="Friends">
              {shownFriends.map((link) => (
                <FriendRow
                  key={link.id}
                  link={link}
                  state={state}
                  current={link.dmChatId !== null && link.dmChatId === currentChatId}
                  onOpen={openFriend}
                  onShowPerson={onShowPerson}
                />
              ))}
            </ul>
            {shownFriends.length < foundFriends.length && (
              <ShowAll total={foundFriends.length} what="friends" onClick={() => setAllFriends(true)} />
            )}
          </Section>
        )}

        {foundPast.length > 0 && (
          <Section title="Past chats">
            <ul aria-label="Past chats">
              {shownPast.map((chat) => (
                <PastRow
                  key={chat.chatId}
                  chat={chat}
                  status={state.links.get(chat.person.id)?.status}
                  current={chat.chatId === currentChatId}
                  onShowPerson={onShowPerson}
                  onOpen={(chatId) => {
                    appFlow.openPast(chatId)
                    onNavigate()
                  }}
                />
              ))}
            </ul>
            {shownPast.length < foundPast.length && (
              <ShowAll total={foundPast.length} what="past chats" onClick={() => setAllPast(true)} />
            )}
          </Section>
        )}

        {query && foundFriends.length + foundPast.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-ink-muted">Nobody here is called “{search.trim()}”.</p>
        )}
        {!query && friends.length === 0 && (
          <div className="m-auto px-4 py-8 text-center">
            {state.loaded ? (
              <>
                <BoxCat className="mx-auto w-32" />
                <p className="mt-3 font-display text-lg font-semibold">No friends yet</p>
                <p className="mt-1 text-sm text-balance text-ink-muted">
                  {state.recent.length > 0
                    ? 'Enjoyed one of these chats? Press the plus next to their name.'
                    : 'Press Add friend in a chat you enjoy. If they accept, it stays here for good.'}
                </p>
              </>
            ) : (
              <p className="text-sm text-ink-muted">Loading your chats</p>
            )}
          </div>
        )}
        {!query && friends.length > 0 && friends.length + state.recent.length + requests.length < ROOM_FOR_CAT && (
          <MusicCat className="mx-auto mt-auto w-44 shrink-0 pt-6 low:hidden" />
        )}
      </div>

      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Settings"
        className="flex items-center gap-3 border-t border-line bg-surface-raised px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-left transition-colors hover:bg-line-strong"
      >
        <BubbleAvatar seed={profile.avatarSeed} className="size-10" />
        <span className="min-w-0 flex-1">
          <bdi className="block truncate font-semibold">{profile.alias}</bdi>
          <span className="block truncate text-sm text-ink-muted">{profile.username ? `@${profile.username}` : 'Settings'}</span>
        </span>
        <Settings aria-hidden className="size-5 text-ink-muted" />
      </button>
    </div>
  )
}
