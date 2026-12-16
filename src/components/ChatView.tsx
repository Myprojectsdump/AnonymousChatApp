import { ArrowLeft, Ellipsis, LockOpen } from 'lucide-react'
import { lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useConfirmedSkip } from '../hooks/useConfirmedSkip.ts'
import { ESCAPE_LEVEL, useEscapeLayer } from '../hooks/useEscapeLayer.ts'
import { useStore } from '../hooks/useStore.ts'
import { useViewportHeight } from '../hooks/useViewportHeight.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { IcebreakerGame } from '../lib/crypto.ts'
import { friendLog } from '../lib/friendLog.ts'
import { dealCard, isInstant } from '../lib/games.ts'
import type { ChatSession, ChatState } from '../lib/chatSession.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { containsLink } from '../lib/links.ts'
import { LINK_ATTEMPTS_ALLOWED, standing } from '../lib/standing.ts'
import { deservesKarma, type FriendLink, type SocialStore } from '../lib/social.ts'
import { formatLastSeen } from '../lib/time.ts'
import { ShieldPal } from './art/Pals.tsx'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { Composer, type ComposerMode } from './Composer.tsx'
import { DrawerButton } from './DrawerButton.tsx'
import {
  AddFriendButton,
  AvoidButton,
  KarmaButton,
  ReturnBar,
} from './FriendControls.tsx'
import { IcebreakerDialog } from './IcebreakerDialog.tsx'
import { LazyBoundary } from './LazyBoundary.tsx'
import { ActionSheet, type MessageHandlers } from './MessageActions.tsx'
import { FriendNote } from './FriendNote.tsx'
import { MessageList, type ChatNote } from './MessageList.tsx'
import { NoticeButton } from './NoticeCenter.tsx'
import { PersonSheet } from './PersonSheet.tsx'
import { SkipButton, SkipLabel } from './SkipButton.tsx'
import { SwipeToSkip } from './SwipeToSkip.tsx'

const loadShield = () => import('./SecurityShieldModal.tsx')
const loadDrawer = () => import('./StickerGifDrawer.tsx')
const loadMoment = () => import('./ShareMomentModal.tsx')
const SecurityShieldModal = lazy(() => loadShield().then((module) => ({ default: module.SecurityShieldModal })))
const StickerGifDrawer = lazy(() => loadDrawer().then((module) => ({ default: module.StickerGifDrawer })))
const ShareMomentModal = lazy(() => loadMoment().then((module) => ({ default: module.ShareMomentModal })))

const NOTICE_MS = 9_000

// -----------------------------------------------------------------------------
// Header
// -----------------------------------------------------------------------------

function OnlineDot({ online }: { online: boolean }) {
  return (
    <p data-testid="partner-presence" className="flex shrink-0 items-center gap-1.5 text-ink-muted">
      <span
        aria-hidden
        className={`size-2 rounded-full transition-colors duration-300 ${online ? 'bg-emerald' : 'bg-line-strong'}`}
      />
      <span className={online ? 'text-emerald-soft' : ''}>{online ? 'Online' : 'Offline'}</span>
    </p>
  )
}

/** Says nothing until it is known, so that nobody looks away who is in fact here. */
function PresenceLine({ link, online }: { link: FriendLink; online: boolean | null }) {
  return (
    <p className="flex shrink-0 items-center gap-1.5 text-ink-muted">
      {online && <span aria-hidden className="size-2 rounded-full bg-emerald" />}
      <span className={online ? 'text-emerald-soft' : ''}>
        {online ? 'Online' : online === false && formatLastSeen(link.person.lastSeenAt)}
      </span>
      {link.streak >= 2 && (
        <span title={`${link.streak} days in a row`} className="shrink-0 font-semibold text-amber tabular-nums">
          🔥 {link.streak}
        </span>
      )}
    </p>
  )
}

function ChatHeader({
  state,
  link,
  online,
  returnBar,
  onClose,
  onOpenSafety,
  onOpenProfile,
}: {
  state: ChatState
  link: FriendLink | null
  online: boolean | null
  returnBar: ReactNode
  /** Only for a chat opened on top of something else. */
  onClose: (() => void) | null
  onOpenSafety: () => void
  onOpenProfile: () => void
}) {
  const { partner } = state
  return (
    <header className="border-b border-line bg-surface px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-6">
      <div className="drop-in mx-auto chat-width">
        {returnBar}
        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              aria-label="Close this chat"
              title="Back"
              onClick={onClose}
              className="btn-icon -ml-2 size-11!"
            >
              <ArrowLeft aria-hidden className="size-5.5" />
            </button>
          )}
          <DrawerButton />
          {/* The button lies over the face, the name and the lines below it. */}
          <div className="group relative flex min-w-0 flex-1 items-center gap-2.5 rounded-xl">
            <BubbleAvatar
              seed={partner?.avatarSeed ?? state.chatId}
              className="size-9 shrink-0 transition-[scale] duration-300 group-hover:scale-108"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-base leading-tight font-semibold sm:text-lg sm:leading-tight">
                <bdi>{partner?.alias ?? 'Stranger'}</bdi>
              </h1>
              <div className="flex items-baseline gap-2 text-xs sm:text-sm">
                {link?.status === 'friends' ? (
                  <PresenceLine link={link} online={online} />
                ) : (
                  state.status === 'active' && online !== null && <OnlineDot online={online} />
                )}
                {partner && <p className="truncate text-ink-muted max-sm:hidden">@{partner.username}</p>}
              </div>
            </div>
            {partner && (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Profile of ${partner.alias}`}
                title="See their profile"
                onClick={onOpenProfile}
                className="tap absolute inset-0 rounded-xl"
              />
            )}
          </div>
          {partner && state.chatType === 'random' && (
            <AddFriendButton chatId={state.chatId} alias={partner.alias} link={link} />
          )}
          {/* On the smallest screens an opened chat has its back button here instead. */}
          <NoticeButton className={onClose ? '-mr-2 max-[30rem]:hidden' : '-mr-2'} />
          {partner && (
            <button
              type="button"
              aria-label="Safety options"
              aria-haspopup="dialog"
              title="Block or report"
              onClick={onOpenSafety}
              className="btn-icon -mr-2 size-11!"
            >
              <Ellipsis aria-hidden className="size-5.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  )
}

// -----------------------------------------------------------------------------
// Other states
// -----------------------------------------------------------------------------

function LockedNotice({ security, canSkip }: { security: ChatState['security']; canSkip: boolean }) {
  const advice = canSkip
    ? 'Skip to meet someone new.'
    : 'To talk again, remove each other as friends and meet in a new chat.'
  if (security.phase === 'tampered') {
    return (
      <div role="alert" className="m-auto max-w-md p-6 text-center">
        <ShieldPal upset className="mx-auto size-24" />
        <h2 className="mt-4 font-display text-xl font-semibold">This chat is not safe to use</h2>
        <p className="mt-2 text-ink-muted">{security.message}</p>
        <p className="mt-2 text-ink-muted">
          It can also happen when your partner has reset their browser. Either way, messages are blocked
          to protect you. {advice}
        </p>
      </div>
    )
  }
  return (
    <div role="alert" className="m-auto max-w-md p-6 text-center">
      <LockOpen aria-hidden className="mx-auto size-12 text-amber" />
      <h2 className="mt-4 font-display text-xl font-semibold">The key for this chat is gone</h2>
      <p className="mt-2 text-ink-muted">
        It was stored only in this browser, and the browser data has been cleared. Nobody can recover
        it, so these messages cannot be opened again. {advice}
      </p>
    </div>
  )
}

/** Remembers on this device how far this chat has been read, while it is really visible. */
function useReadMarker(social: SocialStore, chatId: string, newestIncoming: string | undefined) {
  useEffect(() => {
    social.setOpenChat(chatId)
    return () => social.setOpenChat(null)
  }, [social, chatId])
  useEffect(() => {
    if (!newestIncoming) return
    const mark = () => {
      if (document.visibilityState === 'visible') social.markRead(chatId, newestIncoming)
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [social, chatId, newestIncoming])
}

/** What can still be done once a chat is over. */
function EndedFooter({
  state,
  place,
  link,
}: {
  state: ChatState
  place: ChatPlace
  link: FriendLink | null
}) {
  const { endedBy, chatId, chatType, partner } = state
  const alias = partner?.alias ?? 'Stranger'
  if (chatType === 'friend_dm') {
    return (
      <div role="status" className="mx-auto max-w-md text-center">
        <p className="font-semibold">This friend chat is closed</p>
        <p className="mt-1 text-sm text-ink-muted">One of you removed the other as a friend.</p>
        <button type="button" onClick={appFlow.closeOpened} className="btn-secondary mt-3 w-full">
          Close
        </button>
      </div>
    )
  }
  const dmChatId = link?.status === 'friends' ? link.dmChatId : null
  return (
    <div className="mx-auto chat-width text-center">
      <p role="status" className="font-semibold">
        {endedBy === 'me' ? 'You skipped this chat' : 'Stranger skipped the chat'}
      </p>
      {deservesKarma(state) && (
        <div className="mt-2">
          <KarmaButton chatId={chatId} />
        </div>
      )}
      {place === 'past' ? (
        <div className="mx-auto mt-3 max-w-md">
          {dmChatId ? (
            <button type="button" onClick={() => appFlow.openFriend(dmChatId)} className="btn-primary w-full">
              Open your friend chat
            </button>
          ) : (
            <AddFriendButton large chatId={chatId} alias={alias} link={link} />
          )}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={appFlow.backToLobby} className="btn-secondary">
            Back to lobby
          </button>
          <button type="button" onClick={appFlow.findNext} className="btn-primary">
            Find next stranger
          </button>
        </div>
      )}
      {link?.status !== 'friends' && <AvoidButton key={chatId} chatId={chatId} alias={alias} />}
    </div>
  )
}

type Overlay =
  | { kind: 'shield' | 'safety' | 'profile' }
  | { kind: 'drawer'; start: 'stickers' | 'games' }
  | { kind: 'icebreaker'; game: 'wyr' | '2t1l' }
  | { kind: 'menu' | 'moment'; messageId: string }

/** random: the current one. dm and past: opened from the drawer, on top of everything else. */
export type ChatPlace = 'random' | 'dm' | 'past'

type ChatViewProps = {
  session: ChatSession
  place: ChatPlace
  social: SocialStore
  engine: MatchmakingEngine
  userId: string
  /** The random chat that carries on underneath this one. */
  random: ChatSession | null
}

export function ChatView({ session, place, social, engine, userId, random }: ChatViewProps) {
  const state = useStore(session)
  useViewportHeight()
  const { status, security, connection, problem, historyLoaded, messages } = state
  const locked = security.phase === 'tampered' || security.phase === 'missing-key'
  const partnerName = state.partner?.alias ?? 'Stranger'
  const { links, online } = useStore(social)
  const link = (state.partner && links.get(state.partner.id)) ?? null
  const isOnline = state.partner !== null && online.has(state.partner.id)
  const friendEvents = useStore(friendLog)
  const notes = useMemo<ChatNote[]>(() => {
    if (!link) return []
    const steps = friendEvents.filter((event) => event.linkId === link.id)
    return steps.flatMap((event, index) => {
      const latest = index === steps.length - 1
      // An open request is shown wherever the two are talking, even if it was sent from an older chat.
      if (event.chatId !== session.chatId && !(latest && link.status === 'incoming' && place === 'random')) return []
      return {
        key: `${event.step}:${event.at}`,
        at: event.at,
        mine: event.step === 'sent' || event.step === 'declined' || event.step === 'withdrawn',
        card: <FriendNote event={event} latest={latest} link={link} social={social} />,
      }
    })
  }, [friendEvents, link, place, session.chatId, social])
  // A friend may have the app open without this chat. A stranger is only ever visible in here.
  const partnerOnline =
    link?.status === 'friends' && isOnline ? true : state.partnerOnline
  const canSkip = place === 'random' && status === 'active' && state.chatType !== 'friend_dm'
  useReadMarker(social, session.chatId, messages.findLast((message) => !message.mine)?.createdAt)

  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [modeRef, setModeRef] = useState<{ kind: 'reply' | 'edit'; messageId: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [idea, setIdea] = useState<{ text: string } | null>(null)
  const play = useCallback(
    (game: IcebreakerGame) => {
      if (!isInstant(game)) {
        setOverlay({ kind: 'icebreaker', game })
        return
      }
      const played = session.getSnapshot().messages.flatMap(({ content }) =>
        content.type === 'icebreaker_prompt' ? content.promptId : [],
      )
      session.send(dealCard(game, new Set(played)))
      setOverlay(null)
    },
    [session],
  )
  const closeOverlay = useCallback(() => setOverlay(null), [])
  const cancelMode = useCallback(() => setModeRef(null), [])

  // Looked up on every render, so a message deleted in the meantime also ends the mode or menu.
  const findLive = (id: string) => messages.find((item) => item.id === id && item.content.type !== 'deleted')
  const modeMessage = modeRef && status === 'active' ? findLive(modeRef.messageId) : undefined
  const mode: ComposerMode = modeRef && modeMessage ? { kind: modeRef.kind, message: modeMessage } : null
  const menuMessage =
    overlay?.kind === 'menu' && status === 'active' ? findLive(overlay.messageId) : undefined
  // Also after the chat has ended, because the messages are still on the screen.
  const momentId = overlay?.kind === 'moment' ? overlay.messageId : null
  const shieldFingerprint =
    overlay?.kind === 'shield' && security.phase === 'verified' ? security.fingerprint : null
  const composing = status === 'active' && !locked
  const openPanel = overlay?.kind === 'drawer' && composing ? overlay.start : null
  const icebreakerOpen = overlay?.kind === 'icebreaker' && composing
  const personOpen = (overlay?.kind === 'safety' || overlay?.kind === 'profile') && state.partner !== null
  const somethingOpen = Boolean(
    menuMessage || momentId || shieldFingerprint || openPanel || icebreakerOpen || personOpen,
  )

  const performSkip = useCallback(async () => {
    await session.skip()
    appFlow.findNext()
  }, [session])
  const skip = useConfirmedSkip(canSkip, performSkip)

  // Dialogs and the friends drawer close themselves first. Only an uncovered chat arms Skip.
  useEscapeLayer(ESCAPE_LEVEL.chat, () => {
    if (openPanel) closeOverlay()
    else if (mode) cancelMode()
    else skip.advance()
  })

  // Fetched ahead of time, so they also open when the connection is gone later.
  useEffect(() => {
    const timer = setTimeout(() => {
      void Promise.allSettled([loadDrawer(), loadShield(), loadMoment()])
    }, 1_500)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  /** The text stays where it was typed, so the link can be taken out. */
  const refuseLink = useCallback(() => {
    setNotice('Links and email addresses cannot be sent here, because they are used for scams.')
    standing.recordLinkAttempt().then(
      ({ banned, linkAttempts }) => {
        if (banned) return
        setNotice(
          linkAttempts >= LINK_ATTEMPTS_ALLOWED
            ? 'Links cannot be sent here. This is your last warning: one more try within a day gets you banned.'
            : 'Links and email addresses cannot be sent here, because they are used for scams. Trying again and again gets you banned.',
        )
      },
      () => undefined, // Offline. The link was not sent in any case.
    )
  }, [])

  const handlers = useMemo<Omit<MessageHandlers, 'onJumpTo'>>(() => {
    const report = (what: string) => (cause: unknown) =>
      setNotice(`${what} ${cause instanceof Error ? cause.message : String(cause)}`)
    return {
      onReact: (id, emoji) =>
        void session.toggleReaction(id, emoji).catch(report('Your reaction was not saved.')),
      onReply: (messageId) => setModeRef({ kind: 'reply', messageId }),
      onEdit: (messageId) => setModeRef({ kind: 'edit', messageId }),
      onDelete: (id) => void session.deleteForBoth(id).catch(report('The message was not deleted.')),
      onOpenMenu: (messageId) => setOverlay({ kind: 'menu', messageId }),
      onRetry: (id) => session.retry(id),
      onAnswer: (promptId, choice) => void session.answerIcebreaker(promptId, choice),
      onPlayAgain: play,
      onShare: (messageId) => setOverlay({ kind: 'moment', messageId }),
    }
  }, [session, play])

  return (
    <main className="fixed top-0 right-0 left-(--sidebar) flex h-(--app-height,100dvh) flex-col bg-canvas">
      <ChatHeader
        state={state}
        link={link}
        online={partnerOnline}
        returnBar={place === 'random' ? null : <ReturnBar random={random} engine={engine} />}
        onClose={place === 'random' ? null : appFlow.closeOpened}
        onOpenSafety={() => setOverlay({ kind: 'safety' })}
        onOpenProfile={() => setOverlay({ kind: 'profile' })}
      />

      {status === 'active' && (problem || connection === 'down') && (
        <p role="status" className="bg-surface-raised px-4 py-2 text-center text-sm text-ink-muted">
          Connection lost. Reconnecting, and your chat stays open.
        </p>
      )}

      <SwipeToSkip enabled={canSkip && !somethingOpen && skip.phase !== 'skipping'} onSkip={skip.skipNow}>
        {locked ? (
          <div className="flex min-h-0 flex-1 overflow-y-auto">
            <LockedNotice security={security} canSkip={canSkip} />
          </div>
        ) : (
          <MessageList
            state={state}
            partnerOnline={partnerOnline}
            notes={notes}
            handlers={handlers}
            onOpenShield={() => setOverlay({ kind: 'shield' })}
            onIdea={(text) => setIdea({ text })}
          />
        )}

        <footer className="bg-canvas px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {skip.error && (
            <p role="alert" className="mx-auto mb-2 chat-width text-sm text-rose-soft">
              The chat was not skipped. {skip.error}
            </p>
          )}
          {notice && (
            <p role="alert" className="mx-auto mb-2 chat-width text-sm text-rose-soft">
              {notice}
            </p>
          )}
          {openPanel && (
            <LazyBoundary
              loading={<div className="mb-2 h-[min(19rem,42dvh)]" />}
              failed={
                <p role="alert" className="mx-auto mb-3 chat-width text-sm text-rose-soft">
                  Stickers could not be loaded. Check your connection and reload the page.
                </p>
              }
            >
              <StickerGifDrawer
                key={openPanel}
                start={openPanel}
                onClose={closeOverlay}
                onPlay={play}
                onIdea={(text) => {
                  setIdea({ text })
                  closeOverlay()
                }}
                onPick={(body) => {
                  const replyToId = mode?.kind === 'reply' ? mode.message.id : null
                  if (session.send({ ...body, replyToId })) cancelMode()
                  closeOverlay()
                }}
              />
            </LazyBoundary>
          )}
          {status === 'ended' ? (
            <EndedFooter state={state} place={place} link={link} />
          ) : locked && !canSkip ? (
            <p className="py-2 text-center text-sm text-ink-muted">You cannot write in this chat.</p>
          ) : locked ? (
            <button
              type="button"
              onClick={skip.advance}
              disabled={skip.phase === 'skipping'}
              className="btn-primary mx-auto w-full max-w-md"
            >
              <SkipLabel phase={skip.phase} idle="Skip this chat" />
            </button>
          ) : (
            <Composer
              leading={canSkip && <SkipButton skip={skip} />}
              disabled={security.phase !== 'verified' || !historyLoaded}
              mode={mode}
              partnerName={partnerName}
              idea={idea}
              panel={openPanel}
              onSend={(text, replyToId) => {
                if (!containsLink(text)) return session.sendText(text, replyToId)
                refuseLink()
                return false
              }}
              onSaveEdit={(id, text) => {
                if (containsLink(text)) refuseLink()
                return session.editText(id, text)
              }}
              onCancelMode={cancelMode}
              onTyping={(typing) => session.setTyping(typing)}
              onTogglePanel={(start) => setOverlay(openPanel === start ? null : { kind: 'drawer', start })}
              onOpenIcebreaker={() => setOverlay({ kind: 'icebreaker', game: 'wyr' })}
            />
          )}
        </footer>
      </SwipeToSkip>

      {personOpen && state.partner && (
        <PersonSheet
          start={overlay.kind === 'profile' ? 'profile' : 'menu'}
          person={state.partner}
          chatId={session.chatId}
          userId={userId}
          link={link}
          online={partnerOnline}
          social={social}
          onShowSecurity={security.phase === 'verified' ? () => setOverlay({ kind: 'shield' }) : null}
          onMessage={place === 'past' ? appFlow.openFriend : null}
          onGone={place === 'random' ? appFlow.backToLobby : appFlow.closeOpened}
          onClose={closeOverlay}
        />
      )}
      {menuMessage && (
        <ActionSheet
          key={menuMessage.id}
          message={menuMessage}
          answers={state.answers.get(menuMessage.id)}
          handlers={{ ...handlers, onJumpTo: () => undefined }}
          onClose={closeOverlay}
        />
      )}
      {momentId && (
        <LazyBoundary failed={null}>
          <ShareMomentModal
            startId={momentId}
            messages={messages}
            answers={state.answers}
            partner={state.partner}
            onClose={closeOverlay}
          />
        </LazyBoundary>
      )}
      {overlay?.kind === 'icebreaker' && composing && (
        <IcebreakerDialog
          start={overlay.game}
          onClose={closeOverlay}
          onSendWyr={(prompt) => {
            session.send(prompt)
            closeOverlay()
          }}
          onSendTwoTruths={(prompt, lieIndex) => {
            if (prompt.options.some(containsLink)) refuseLink()
            else session.sendTwoTruths(prompt, lieIndex)
            closeOverlay()
          }}
        />
      )}
      {shieldFingerprint && (
        <LazyBoundary failed={null}>
          <SecurityShieldModal
            fingerprint={shieldFingerprint}
            partnerName={partnerName}
            onClose={closeOverlay}
          />
        </LazyBoundary>
      )}
    </main>
  )
}
