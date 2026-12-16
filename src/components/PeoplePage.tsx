import { Search, Settings, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow, type AppState } from '../lib/appFlow.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { listFriends, listRequests, type SocialStore } from '../lib/social.ts'
import type { RecentChat } from '../lib/storage.ts'
import { formatPeriod } from '../lib/time.ts'
import { BoxCat, MusicCat } from './art/Pals.tsx'
import { FriendRow, PastRow, RequestRow, Section, StrangerSection } from './PeopleRows.tsx'
import type { ShowPerson } from './PersonFace.tsx'
import { SlidingPill } from './SlidingPill.tsx'

type Tab = 'friends' | 'history'

/** Case and a leading @ do not matter. */
function matches(query: string, ...names: string[]): boolean {
  return names.some((name) => name.toLowerCase().includes(query))
}

/** The list is sorted already, so neighbours of the same period belong together. */
function byPeriod(chats: readonly RecentChat[]): [string, RecentChat[]][] {
  const groups: [string, RecentChat[]][] = []
  for (const chat of chats) {
    const period = formatPeriod(chat.endedAt)
    const last = groups.at(-1)
    if (last?.[0] === period) last[1].push(chat)
    else groups.push([period, [chat]])
  }
  return groups
}

/**
 * Everybody this person has met: the friends, and the chats that are over. Two sections next to
 * each other where the screen has the room, and two tabs on a phone.
 */
export function PeoplePage({
  social,
  engine,
  random,
  opened,
  onClose,
  onShowPerson,
  onOpenSettings,
}: {
  social: SocialStore
  engine: MatchmakingEngine
  random: AppState['random']
  opened: AppState['opened']
  /** Also called when a chat was opened from here. */
  onClose: () => void
  onShowPerson: ShowPerson
  onOpenSettings: () => void
}) {
  const state = useStore(social)
  const [tab, setTab] = useState<Tab>('friends')
  const [search, setSearch] = useState('')
  const [onlineOnly, setOnlineOnly] = useState(false)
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
  const nobody = query !== '' && foundFriends.length + foundPast.length === 0
  /** A search looks through both, so the tabs step aside for it. */
  const visible = (name: Tab) => (query || tab === name ? '' : 'max-md:hidden')
  const pane =
    'min-w-0 md:overflow-y-auto md:overscroll-contain md:rounded-3xl md:border md:border-line md:bg-surface md:p-4'

  return (
    <div className="flex h-full flex-col bg-canvas">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <h2 className="flex-1 font-display text-xl font-semibold sm:text-2xl">Friends and history</h2>
        {friends.length + state.recent.length > 0 && (
          <label className="text-box flex min-h-11 items-center gap-2 rounded-2xl px-3 focus-within:outline-2 focus-within:outline-cyan max-md:order-1 max-md:w-full md:w-72">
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
        <div className="flex">
          <button type="button" aria-label="Settings" onClick={onOpenSettings} className="btn-icon size-11!">
            <Settings aria-hidden className="size-5.5" />
          </button>
          <button type="button" aria-label="Close friends" onClick={onClose} className="btn-icon size-11!">
            <X aria-hidden className="size-5.5" />
          </button>
        </div>
        {!query && (
          <div role="group" aria-label="What to show" className="segmented order-2 w-full grid-cols-2 md:hidden">
            <SlidingPill />
            {(['friends', 'history'] as const).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
                className="segment"
              >
                {name === 'friends' ? 'Friends' : 'History'}
                <span className="ml-1.5 tabular-nums opacity-75">
                  {name === 'friends' ? friends.length : state.recent.length}
                </span>
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="mx-auto min-h-0 w-full max-w-6xl flex-1 touch-pan-y overflow-y-auto overscroll-contain px-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4 md:grid md:grid-cols-[1.15fr_1fr] md:grid-rows-[minmax(0,1fr)] md:gap-4 md:overflow-visible md:px-6">
        {nobody && (
          <p className="px-4 py-10 text-center text-ink-muted md:col-span-2">Nobody here is called “{search.trim()}”.</p>
        )}

        <div className={`${pane} ${visible('friends')} ${nobody ? 'hidden' : ''}`}>
          {state.problem && (
            <p role="alert" className="mx-2 mb-2 text-sm text-rose-soft">
              {state.problem}
            </p>
          )}
          {!query && (
            <StrangerSection
              engine={engine}
              random={random}
              elsewhere={opened !== null}
              onNavigate={onClose}
              onShowPerson={onShowPerson}
            />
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
              <ul aria-label="Friends" className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-2">
                {foundFriends.map((link) => (
                  <FriendRow
                    key={link.id}
                    link={link}
                    state={state}
                    roomy
                    current={link.dmChatId !== null && link.dmChatId === currentChatId}
                    onOpen={(chatId) => {
                      appFlow.openFriend(chatId)
                      onClose()
                    }}
                    onShowPerson={onShowPerson}
                  />
                ))}
              </ul>
            </Section>
          )}
          {!query && friends.length === 0 && (
            <div className="px-4 py-12 text-center">
              {state.loaded ? (
                <>
                  <BoxCat className="mx-auto w-40" />
                  <p className="mt-3 font-display text-lg font-semibold">No friends yet</p>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-balance text-ink-muted">
                    {state.recent.length > 0
                      ? 'Enjoyed one of your past chats? Press Add friend next to their name.'
                      : 'Press Add friend in a chat you enjoy. If they accept, it stays here for good.'}
                  </p>
                </>
              ) : (
                <p className="text-sm text-ink-muted">Loading your friends</p>
              )}
            </div>
          )}
        </div>

        <div className={`${pane} ${visible('history')} ${nobody ? 'hidden' : ''}`}>
          <h3 className={`mb-1 px-3 font-display text-lg font-semibold ${foundPast.length > 0 ? 'max-md:hidden' : 'hidden'}`}>History</h3>
          {foundPast.length > 0 && (
            <div role="region" aria-label="Past chats">
              {byPeriod(foundPast).map(([period, chats]) => (
                <Section key={period} title={period}>
                  <ul aria-label={`Past chats, ${period}`} className="grid gap-1">
                    {chats.map((chat) => (
                      <PastRow
                        key={chat.chatId}
                        chat={chat}
                        status={state.links.get(chat.person.id)?.status}
                        current={chat.chatId === currentChatId}
                        onShowPerson={onShowPerson}
                        onOpen={(chatId) => {
                          appFlow.openPast(chatId)
                          onClose()
                        }}
                      />
                    ))}
                  </ul>
                </Section>
              ))}
            </div>
          )}
          {!query && state.recent.length === 0 && (
            <div className="px-4 py-12 text-center">
              <MusicCat className="mx-auto w-48" />
              <p className="mt-3 font-display text-lg font-semibold">No past chats yet</p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-balance text-ink-muted">
                When a chat with a stranger ends, it moves here, and you can open it again.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
