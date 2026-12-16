import { History, Settings, X } from 'lucide-react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow, type AppState } from '../lib/appFlow.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { listFriends, type SocialStore } from '../lib/social.ts'
import type { DeviceProfile } from '../lib/storage.ts'
import { BoxCat, MusicCat } from './art/Pals.tsx'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { FriendRow, Section, StrangerSection } from './PeopleRows.tsx'
import type { ShowPerson } from './PersonFace.tsx'

/** Everybody else is on the page of friends and history. */
const QUICK_FRIENDS = 10
/** A cat keeps short lists company and makes way for long ones. */
const ROOM_FOR_CAT = 5

/** The sidebar of wide screens: only what is needed to change between the open chats. */
export function SocialPanel({
  social,
  engine,
  profile,
  random,
  opened,
  onClose,
  onOpenPeople,
  onShowPerson,
  onOpenSettings,
}: {
  social: SocialStore
  engine: MatchmakingEngine
  profile: DeviceProfile
  random: AppState['random']
  opened: AppState['opened']
  onClose: () => void
  onOpenPeople: () => void
  onShowPerson: ShowPerson
  onOpenSettings: () => void
}) {
  const state = useStore(social)
  const friends = listFriends(state)
  const currentChatId = opened?.session.chatId ?? null

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 pt-[max(0.75rem,env(safe-area-inset-top))] pr-3 pl-5">
        <h2 className="flex-1 font-display text-xl font-semibold">Chats</h2>
        <button type="button" aria-label="Close friends" title="Hide this list" onClick={onClose} className="btn-icon size-11!">
          <X aria-hidden className="size-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 touch-pan-y flex-col overflow-y-auto overscroll-contain px-2 pt-2 pb-3">
        {state.problem && (
          <p role="alert" className="mx-2 mb-2 text-sm text-rose-soft">
            {state.problem}
          </p>
        )}
        <StrangerSection engine={engine} random={random} elsewhere={opened !== null} onShowPerson={onShowPerson} />
        {friends.length > 0 ? (
          <>
            <Section title="Friends">
              <ul aria-label="Friends">
                {friends.slice(0, QUICK_FRIENDS).map((link) => (
                  <FriendRow
                    key={link.id}
                    link={link}
                    state={state}
                    current={link.dmChatId !== null && link.dmChatId === currentChatId}
                    onOpen={appFlow.openFriend}
                    onShowPerson={onShowPerson}
                  />
                ))}
              </ul>
            </Section>
            {friends.length < ROOM_FOR_CAT && <MusicCat className="mx-auto mt-auto w-44 shrink-0 pt-6 low:hidden" />}
          </>
        ) : (
          <div className="m-auto px-4 py-8 text-center">
            {state.loaded ? (
              <>
                <BoxCat className="mx-auto w-32" />
                <p className="mt-3 font-display text-lg font-semibold">No friends yet</p>
                <p className="mt-1 text-sm text-balance text-ink-muted">
                  Press Add friend in a chat you enjoy. If they accept, it stays here for good.
                </p>
              </>
            ) : (
              <p className="text-sm text-ink-muted">Loading your chats</p>
            )}
          </div>
        )}
      </div>

      <div className="px-3 pb-3">
        <button type="button" onClick={onOpenPeople} className="btn-secondary min-h-11! w-full">
          <History aria-hidden className="size-4.5" />
          Friends and history
        </button>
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
