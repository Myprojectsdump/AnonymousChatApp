import { CalendarDays, Check, EyeOff, MessageCircle, Sparkles, UserRound, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import { loadPublicProfile, type FriendLink, type PublicProfile, type SocialStore } from '../lib/social.ts'
import { getActiveInterests } from '../lib/storage.ts'
import type { Gender, InterestAudience } from '../types/database.ts'
import { formatJoined, formatLastSeen } from '../lib/time.ts'
import { toasts } from '../lib/toasts.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { AddFriendButton } from './FriendControls.tsx'

/** Someone this user has shared a chat with. */
export type PersonRef = { id: string; alias: string; avatarSeed: string }

const GENDER_LABELS: Record<Gender, string | null> = {
  male: 'Male',
  female: 'Female',
  nonbinary: 'Non-binary',
  unspecified: null,
}

function Fact({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <Icon aria-hidden className="size-4 shrink-0 text-violet-soft" />
      {children}
    </li>
  )
}

function Tags({ title, tags, shared = false }: { title: string; tags: readonly string[]; shared?: boolean }) {
  if (tags.length === 0) return null
  return (
    <section aria-label={title} className="mt-4">
      <h3 className="text-sm font-semibold text-ink-muted">{title}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {tags.map((tag) => (
          <li
            key={tag}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold wrap-anywhere ${
              shared ? 'bg-cyan/15 text-cyan' : 'bg-surface-raised text-ink'
            }`}
          >
            {tag}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Says why there is nothing to see, and where to change it if it is this user's own choice. */
function HiddenInterests({
  hidden,
  mine,
  onChange,
}: {
  hidden: 'by_me' | 'by_them'
  mine: InterestAudience
  onChange: () => void
}) {
  return (
    <section aria-label="Interests" className="card mt-4 flex items-center gap-3 p-3 text-sm">
      <EyeOff aria-hidden className="size-5 shrink-0 text-violet-soft" />
      <p className="min-w-0 flex-1 text-ink-muted">
        {hidden === 'by_them'
          ? 'They keep their interests private.'
          : mine === 'nobody'
            ? 'You show your interests to no one, so you cannot see theirs.'
            : 'You show your interests only to friends, so you can see theirs once you are friends.'}
      </p>
      {hidden === 'by_me' && (
        <button type="button" onClick={onChange} className="min-h-11 shrink-0 px-2 font-semibold text-cyan hover:underline">
          Change
        </button>
      )}
    </section>
  )
}

/** The one thing to do next with this person, depending on how the two stand. */
function FriendAction({
  person,
  chatId,
  link,
  social,
  onMessage,
}: {
  person: PersonRef
  chatId: string
  link: FriendLink | null
  social: SocialStore
  onMessage: ((chatId: string) => void) | null
}) {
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

  if (link?.status === 'friends') {
    const dmChatId = link.dmChatId
    return onMessage && dmChatId ? (
      <button type="button" onClick={() => onMessage(dmChatId)} className="btn-primary w-full">
        <MessageCircle aria-hidden className="size-5" />
        Open chat
      </button>
    ) : null
  }
  if (link?.status === 'incoming') {
    return (
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => void run(() => social.decline(link.id))} className="btn-secondary">
          <X aria-hidden className="size-5" />
          Decline
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => appFlow.acceptRequest(link.id))}
          className="btn-primary"
        >
          <Check aria-hidden className="size-5" />
          Accept
        </button>
      </div>
    )
  }
  if (link?.status === 'outgoing') {
    return (
      <button type="button" disabled={busy} onClick={() => void run(() => social.cancel(link.id))} className="btn-secondary w-full">
        Take back your friend request
      </button>
    )
  }
  return <AddFriendButton large chatId={chatId} alias={person.alias} link={link} />
}

/** What someone has chosen to show about themselves. Only people who shared a chat can see it. */
export function ProfileCard({
  person,
  chatId,
  link,
  online,
  social,
  onMessage,
  onChangePrivacy,
}: {
  person: PersonRef
  chatId: string
  link: FriendLink | null
  online: boolean | null
  social: SocialStore
  onMessage: ((chatId: string) => void) | null
  onChangePrivacy: () => void
}) {
  const { profile: me } = useStore(appFlow)
  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    loadPublicProfile(person.id).then(
      (loaded) => !cancelled && setProfile(loaded),
      (cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : String(cause)),
    )
    return () => {
      cancelled = true
    }
    // Friends may see more, and so does someone who changes their own setting.
  }, [person.id, link?.status, me.interestsVisibleTo])

  const mine = new Set(getActiveInterests(me).map((tag) => tag.toLowerCase()))
  const interests = profile?.interests ?? []
  const shared = interests.filter((tag) => mine.has(tag.toLowerCase()))
  const others = interests.filter((tag) => !mine.has(tag.toLowerCase()))
  const gender = profile && GENDER_LABELS[profile.gender]
  const alias = profile?.alias ?? person.alias

  return (
    <>
      <div className="relative -mx-5 -mt-5 overflow-hidden bg-linear-to-b from-violet-deep to-transparent px-5 pt-7 text-center">
        <BubbleAvatar seed={profile?.avatarSeed ?? person.avatarSeed} headphones cheerful className="reveal-in mx-auto size-28" />
        <h2 id="person-title" className="mt-2 font-display text-2xl font-semibold wrap-anywhere">
          <bdi>{alias}</bdi>
        </h2>
        <p className="min-h-5 text-sm text-ink-muted">{profile && `@${profile.username}`}</p>
        {(online || link?.status === 'friends') && (
          <p className={`mt-1 flex items-center justify-center gap-1.5 text-sm ${online ? 'text-emerald-soft' : 'text-ink-muted'}`}>
            {online && <span aria-hidden className="size-2 rounded-full bg-emerald" />}
            {online ? 'Online' : link && formatLastSeen(link.person.lastSeenAt)}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-center text-sm text-rose-soft">
          {error}
        </p>
      )}
      {!profile && !error && <p className="mt-3 min-h-24 text-center text-sm text-ink-muted">Loading their profile</p>}
      {profile && (
        <div className="reveal-in">
          <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-sm">
            <Fact Icon={CalendarDays}>Joined {formatJoined(profile.joinedAt)}</Fact>
            {gender && <Fact Icon={UserRound}>{gender}</Fact>}
            <Fact Icon={Sparkles}>{profile.karma} karma</Fact>
          </ul>
          <Tags title="You both like" tags={shared} shared />
          <Tags title={shared.length > 0 ? 'Also likes' : 'Likes'} tags={others} />
          {profile.hidden ? (
            <HiddenInterests hidden={profile.hidden} mine={me.interestsVisibleTo} onChange={onChangePrivacy} />
          ) : (
            interests.length === 0 && (
              <p className="mt-4 text-center text-sm text-ink-muted">They have not added any interests yet.</p>
            )
          )}
        </div>
      )}
      <div className="mt-5 empty:hidden">
        <FriendAction person={person} chatId={chatId} link={link} social={social} onMessage={onMessage} />
      </div>
    </>
  )
}
