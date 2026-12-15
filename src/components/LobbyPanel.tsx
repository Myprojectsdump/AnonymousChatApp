import { motion, useMotionValue, useTransform } from 'framer-motion'
import { ChevronDown, Dices, Download, Link2, Pencil, Search, Settings, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { APP_NAME } from '../lib/brand.ts'
import { installPrompt } from '../lib/install.ts'
import type { MatchmakingState } from '../lib/matchmaking.ts'
import {
  getActiveInterests,
  type DeviceProfile,
  type ProfilePatch,
} from '../lib/storage.ts'
import { shareTopicLink } from '../lib/topicLink.ts'
import { HillScene } from './art/Scenery.tsx'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { DrawerButton } from './DrawerButton.tsx'
import { NameEditor } from './NameEditor.tsx'
import { NoticeButton } from './NoticeCenter.tsx'
import { PreferencesForm } from './PreferencesForm.tsx'
import { useShell } from './shell.ts'

const FACE_SPRING = { type: 'spring', stiffness: 320, damping: 22 } as const

type LobbyPanelProps = {
  profile: DeviceProfile
  search: MatchmakingState
  /** Tags that came with the link this page was opened with. */
  linkedTags: readonly string[]
  onDismissLinkedTags: () => void
  onProfileChange: (patch: ProfilePatch) => void
  onSearch: () => void
  onCancel: () => void
}

function NamePill({ profile, onProfileChange }: Pick<LobbyPanelProps, 'profile' | 'onProfileChange'>) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="text-center">
      <p className="text-sm text-ink-muted">Strangers will know you as</p>
      <div className="mt-1.5 flex items-center justify-center gap-1.5">
        <span aria-hidden className="size-11 shrink-0" />
        <button
          type="button"
          aria-label={`Change your name, now ${profile.alias}`}
          title="Change your name"
          onClick={() => setEditing(true)}
          className="flex min-h-12 min-w-0 items-center gap-2 rounded-full border border-violet/60 bg-surface/70 pr-4 pl-5 transition-colors hover:border-violet"
        >
          <bdi className="truncate font-display text-2xl font-semibold sm:text-3xl">{profile.alias}</bdi>
          <Pencil aria-hidden className="size-4 shrink-0 text-violet-soft" />
        </button>
        <button
          type="button"
          aria-label="Give me a new face"
          title="New face"
          onClick={() => onProfileChange({ avatarSeed: crypto.randomUUID() })}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-violet-soft transition-colors hover:bg-surface-raised hover:text-ink"
        >
          <Dices aria-hidden className="size-5" />
        </button>
      </div>
      {profile.username && <p className="mt-1 text-sm text-ink-muted">@{profile.username}</p>}
      {editing && <NameEditor profile={profile} onClose={() => setEditing(false)} />}
    </div>
  )
}

function LinkedTagsBanner({ tags, onDismiss }: { tags: readonly string[]; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="reveal-in mt-4 flex items-center gap-3 rounded-2xl border border-cyan/30 bg-cyan/12 py-1 pr-1 pl-4 text-cyan"
    >
      <Link2 aria-hidden className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 py-2 text-sm font-semibold wrap-anywhere">
        Vibe link loaded: {tags.map((tag) => `#${tag}`).join(', ')}
      </p>
      <button type="button" aria-label="Dismiss" onClick={onDismiss} className="btn-icon size-11!">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}

/** A friend who opens the link starts with the same interests switched on. */
function ShareLinkButton({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return null
  return (
    <button type="button" onClick={() => void shareTopicLink(tags)} className="btn-quiet mx-auto min-h-11! text-ink!">
      <Link2 aria-hidden className="size-5" />
      Share Vibe Link
    </button>
  )
}

function InstallOffer() {
  const { available, dismissed } = useStore(installPrompt)
  if (!available || dismissed) return null
  return (
    <div className="mx-auto mt-3 flex max-w-md items-center rounded-2xl bg-surface pl-1">
      <button
        type="button"
        onClick={() => void installPrompt.install()}
        className="flex min-h-11 flex-1 items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-ink-muted hover:text-ink"
      >
        <Download aria-hidden className="size-4" />
        Install {APP_NAME}
      </button>
      <button
        type="button"
        aria-label="Do not offer again"
        onClick={installPrompt.dismiss}
        className="btn-icon size-11!"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}

/** The user's own face. It hops when tapped, and can be pulled aside and let go, just for fun. */
function LobbyFace({ seed, searching }: { seed: string; searching: boolean }) {
  const [hops, setHops] = useState(0)
  const x = useMotionValue(0)
  const tilt = useTransform(x, [-160, 160], [-38, 38])
  return (
    <motion.div
      layout
      transition={FACE_SPRING}
      className={`relative grid place-items-center ${searching ? 'size-64 short:size-48 sm:size-80 sm:short:size-56 low:size-52!' : 'size-32 short:size-22 sm:size-44 sm:short:size-30 low:size-24!'}`}
    >
      {searching && (
        <div aria-hidden className="reveal-in absolute inset-0">
          <span className="orbit inset-0 border-t-violet text-violet-text" />
          <span className="orbit inset-[12%] border-b-violet text-cyan [animation-direction:reverse] [animation-duration:6.5s]" />
          <span className="orbit inset-[24%] border-t-cyan border-r-cyan/50 after:hidden [animation-duration:4s]" />
        </div>
      )}
      <motion.div
        layout
        drag="x"
        dragSnapToOrigin
        dragElastic={0.45}
        dragConstraints={{ left: 0, right: 0 }}
        dragTransition={{ bounceStiffness: 260, bounceDamping: 9 }}
        whileTap={{ scale: 0.92 }}
        transition={FACE_SPRING}
        style={{ x, rotate: tilt }}
        onTap={() => setHops((count) => count + 1)}
        className="cursor-grab active:cursor-grabbing"
      >
        <div key={hops} className={hops > 0 ? 'hop' : undefined}>
          <BubbleAvatar
            seed={seed}
            headphones
            looking={searching}
            cheerful={!searching}
            excited={!searching}
            className={searching ? 'size-24 short:size-19 sm:size-32 sm:short:size-24' : 'size-26 short:size-18 sm:size-36 sm:short:size-25 low:size-20!'}
          />
        </div>
      </motion.div>
    </motion.div>
  )
}

function ElapsedTime({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1_000))
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return (
    <span role="timer" className="tabular-nums">
      {label}
    </span>
  )
}

function SearchStatus({
  search,
  interests,
}: {
  search: Extract<MatchmakingState, { phase: 'searching' }>
  interests: string[]
}) {
  const detail = search.offline
    ? 'You seem to be offline. The search continues as soon as you are back.'
    : search.expanded && interests.length > 0
      ? 'No one with your interests yet, so we are now looking for anyone who fits your filters.'
      : search.expanded
        ? 'It is quiet right now. You keep your place, and the chat opens as soon as someone arrives.'
        : interests.length > 0
          ? `Looking for someone who likes ${new Intl.ListFormat('en', { type: 'disjunction' }).format(interests.slice(0, 3))}.`
          : 'Looking for anyone who fits your filters.'
  return (
    <div className="rise-in text-center">
      <h1 className="font-display text-2xl font-semibold sm:text-3xl">
        {search.expanded ? 'Searching everywhere' : 'Finding your stranger'}
      </h1>
      <p className="mt-1 text-ink-muted">
        <ElapsedTime since={search.startedAt} />
      </p>
      <p role="status" className="mx-auto mt-3 max-w-xs text-balance text-ink-muted">
        {detail}
      </p>
    </div>
  )
}

export function LobbyPanel({
  profile,
  search,
  linkedTags,
  onDismissLinkedTags,
  onProfileChange,
  onSearch,
  onCancel,
}: LobbyPanelProps) {
  const { openSettings } = useShell()
  const activeTags = getActiveInterests(profile)
  const [editing, setEditing] = useState(false)
  const panelId = useId()
  const searching = search.phase === 'searching'

  // Placed under the character on desktop and pinned to the bottom edge on phones.
  const searchButton = (
    <>
      {search.phase === 'failed' && (
        <p role="alert" className="mb-3 text-center text-sm text-rose-soft">
          The search stopped. {search.message}
        </p>
      )}
      <button type="button" onClick={onSearch} className="btn-primary mx-auto w-full max-w-md">
        <Search aria-hidden className="size-5" />
        Find a stranger
      </button>
      <InstallOffer />
    </>
  )

  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      <HillScene
        cat
        className={`fixed right-0 bottom-0 left-(--sidebar) -z-10 h-[max(16rem,32dvh)] w-[calc(100%-var(--sidebar))] ${
          searching && !editing ? '' : 'max-lg:hidden'
        }`}
      />
      <header className="flex items-center gap-3">
        <DrawerButton />
        <p className="flex flex-1 items-center justify-center gap-2 font-display text-lg font-semibold lg:justify-start">
          <img src="/favicon.svg" alt="" className="size-7" />
          {APP_NAME}
        </p>
        <div className="flex items-center">
          <NoticeButton />
          <button type="button" aria-label="Settings" onClick={openSettings} className="btn-icon size-11!">
            <Settings aria-hidden className="size-5.5" />
          </button>
        </div>
      </header>
      {linkedTags.length > 0 && <LinkedTagsBanner tags={linkedTags} onDismiss={onDismissLinkedTags} />}

      <div
        className={`flex flex-1 flex-col gap-5 pt-4 low:pt-1 lg:grid lg:items-center lg:gap-16 lg:pb-12 ${
          searching && !editing ? 'justify-center' : 'low:grid low:grid-cols-[1fr_1.3fr] lg:grid-cols-[1fr_1.15fr]'
        }`}
      >
        {/* Stays in the middle of the screen while a long list of interests scrolls beside it. */}
        <section
          className={`flex flex-col items-center gap-3 ${
            searching && !editing
              ? 'low:grid low:grid-cols-[auto_20rem] low:justify-center low:gap-x-12 low:*:first:row-span-2'
              : 'low:sticky low:top-2 low:self-start lg:sticky lg:top-4 lg:min-h-[calc(100dvh-9rem)] lg:justify-center lg:self-start'
          }`}
        >
          <LobbyFace seed={profile.avatarSeed} searching={searching} />

          {searching ? (
            <SearchStatus search={search} interests={activeTags} />
          ) : (
            <>
              <h1 className="sr-only">Lobby</h1>
              <div className="rise-in w-full max-w-sm">
                <NamePill profile={profile} onProfileChange={onProfileChange} />
                <ShareLinkButton tags={activeTags} />
                <div className="mt-4 hidden low:mt-1 low:block lg:block">{searchButton}</div>
              </div>
            </>
          )}

          {searching && (
            <div className="rise-in flex w-full max-w-sm flex-col gap-2 [animation-delay:60ms]">
              <button
                type="button"
                aria-expanded={editing}
                aria-controls={panelId}
                onClick={() => setEditing((open) => !open)}
                className="btn-secondary"
              >
                {editing ? 'Done editing' : 'Edit interests and filters'}
                <ChevronDown
                  aria-hidden
                  className={`size-4 transition-transform ${editing ? 'rotate-180' : ''}`}
                />
              </button>
              <ShareLinkButton tags={activeTags} />
              <button type="button" onClick={onCancel} className="btn-quiet">
                Cancel search
              </button>
            </div>
          )}
        </section>

        {(!searching || editing) && (
          <section
            id={panelId}
            aria-label="Filters and interests"
            className="rise-in rounded-3xl border border-line bg-surface p-4 low:mb-3 sm:p-5"
          >
            {searching && (
              <p className="mb-5 text-sm text-ink-muted">
                Changes apply right away. You keep your place in the queue.
              </p>
            )}
            <PreferencesForm profile={profile} onChange={onProfileChange} />
          </section>
        )}
      </div>

      {searching ? (
        <div className="h-[max(2rem,env(safe-area-inset-bottom))]" />
      ) : (
        <div className="sticky bottom-0 -mx-4 mt-3 low:hidden lg:hidden bg-linear-to-t from-canvas from-70% to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
          {searchButton}
        </div>
      )}
    </main>
  )
}
