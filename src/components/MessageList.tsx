import { ArrowDown } from 'lucide-react'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { prefersCalm, springCurve } from '../lib/motion.ts'
import type { ChatMessage, ChatState } from '../lib/chatSession.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { ChatOpening } from './ChatOpening.tsx'
import type { MessageHandlers } from './MessageActions.tsx'
import { MessageBubble } from './MessageBubble.tsx'
import { PresenceNote } from './PresenceNote.tsx'

/** Within this distance of the end, new messages keep the view scrolled to the bottom. */
const STICK_TO_BOTTOM_PX = 120
const HIGHLIGHT_MS = 1_600
/** More than this is a loaded history and not a new message. */
const MAX_GLIDE_PX = 420

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

function dayLabel(date: Date): string {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return dayFormat.format(date)
}

/** As shown: the same numbers on the clock. */
function sameMinute(a: ChatMessage, b: ChatMessage): boolean {
  return Math.floor(Date.parse(a.createdAt) / 60_000) === Math.floor(Date.parse(b.createdAt) / 60_000)
}

/** By the index of the message they come before. The ones after the last message are at the end. */
function placeNotes(notes: readonly ChatNote[], messages: readonly ChatMessage[]): Map<number, ChatNote[]> {
  const placed = new Map<number, ChatNote[]>()
  for (const note of notes) {
    const later = messages.findIndex((message) => Date.parse(message.createdAt) > Date.parse(note.at))
    const index = later === -1 ? messages.length : later
    placed.set(index, [...(placed.get(index) ?? []), note])
  }
  return placed
}

function Notes({ notes }: { notes: readonly ChatNote[] | undefined }) {
  return notes?.map(({ key, card }) => (
    <li key={key} className="my-4">
      {card}
    </li>
  ))
}

function replyTargetOf({ content }: ChatMessage): string | null {
  return 'replyToId' in content ? (content.replyToId ?? null) : null
}

function TypingBubble({ seed, name }: { seed: string; name: string }) {
  return (
    <div role="status" className="reveal-in mt-3 flex items-center gap-2 self-start">
      <BubbleAvatar seed={seed} className="size-7" />
      <p className="flex items-center gap-2 rounded-2xl rounded-tl-sm bg-surface-raised px-3 py-2 text-sm text-ink-muted">
        <span className="wrap-anywhere">{name} is typing...</span>
        <span aria-hidden className="flex gap-1">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="typing-dot size-1.5 rounded-full bg-cyan"
              style={{ animationDelay: `${dot * 0.16}s` }}
            />
          ))}
        </span>
      </p>
    </div>
  )
}

/** Something that happened in the chat and is not a message. */
export type ChatNote = { key: string; at: string; mine: boolean; card: ReactNode }

type MessageListProps = {
  state: ChatState
  /** Oldest first. */
  notes: readonly ChatNote[]
  partnerOnline: boolean | null
  handlers: Omit<MessageHandlers, 'onJumpTo'>
  onOpenShield: () => void
  onIdea: (text: string) => void
}

export function MessageList({ state, notes, partnerOnline, handlers, onOpenShield, onIdea }: MessageListProps) {
  const { messages, answers, partner, historyLoaded, security, status, partnerTyping } = state
  const scrollerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const listHeight = useRef(0)
  const stickRef = useRef(true)
  const lastTop = useRef(0)
  const [unseen, setUnseen] = useState(false)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const placed = useMemo(() => placeNotes(notes, messages), [notes, messages])
  const lastMessage = messages.at(-1)
  const lastNote = placed.get(messages.length)?.at(-1)
  const lastId = lastNote?.key ?? lastMessage?.id
  const lastIsMine = (lastNote ?? lastMessage)?.mine === true
  const avatarSeed = partner?.avatarSeed ?? state.chatId
  // Someone who has become a friend is no longer called a stranger.
  const partnerLabel = (state.chatType === 'friend_dm' && partner?.alias) || 'Stranger'

  const scrollToEnd = useCallback((behavior: ScrollBehavior) => {
    const scroller = scrollerRef.current
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior })
    stickRef.current = true
    setUnseen(false)
  }, [])

  useLayoutEffect(() => {
    const height = listRef.current?.offsetHeight ?? 0
    const grown = height - listHeight.current
    const hadMessages = listHeight.current > 0
    listHeight.current = height
    if (!lastId) return
    // Your own new message always brings you down. Someone else's only if you are near the end.
    if (!stickRef.current && !lastIsMine) {
      setUnseen(true)
      return
    }
    scrollToEnd('instant')
    // The chat is already in its new place. It glides there from where it was.
    if (hadMessages && grown > 0 && grown < MAX_GLIDE_PX && !prefersCalm()) {
      contentRef.current?.animate([{ translate: `0 ${grown}px` }, { translate: '0 0' }], {
        duration: 420,
        easing: springCurve('--spring-firm'),
        composite: 'add',
      })
    }
  }, [lastId, lastIsMine, scrollToEnd])

  // The phone keyboard shrinks the view, and stickers, reactions, edits and the typing bubble
  // change the height of the content. Stay at the end through all of it.
  useEffect(() => {
    const scroller = scrollerRef.current
    const content = contentRef.current
    if (!scroller || !content) return
    const observer = new ResizeObserver(() => {
      if (stickRef.current) scrollToEnd('instant')
    })
    observer.observe(scroller)
    observer.observe(content)
    return () => observer.disconnect()
  }, [scrollToEnd])

  useEffect(() => {
    if (!highlightedId) return
    const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS)
    return () => clearTimeout(timer)
  }, [highlightedId])

  const allHandlers = useMemo<MessageHandlers>(
    () => ({
      ...handlers,
      onJumpTo(messageId) {
        const target = scrollerRef.current?.querySelector(`[data-message-id="${CSS.escape(messageId)}"]`)
        if (!target) return
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        target.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' })
        setHighlightedId(messageId)
      },
    }),
    [handlers],
  )

  function handleScroll() {
    const scroller = scrollerRef.current
    if (!scroller) return
    const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight
    const movedUp = scroller.scrollTop < lastTop.current
    lastTop.current = scroller.scrollTop
    if (distance < STICK_TO_BOTTOM_PX) {
      stickRef.current = true
      setUnseen(false)
    } else if (movedUp) {
      // Only a person scrolls up. Being far from the end can also mean that a lot has just arrived.
      stickRef.current = false
    }
  }

  const byId = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages])

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        // Vertical panning stays native; horizontal movement belongs to swipe-to-skip.
        className="h-full touch-pan-y touch-pinch-zoom overflow-x-hidden overflow-y-auto overscroll-contain px-3 sm:px-6"
      >
        <div ref={contentRef} className="mx-auto flex min-h-full chat-width flex-col justify-end py-3">
          {historyLoaded ? (
            <ChatOpening state={state} fresh={messages.length === 0} onOpenShield={onOpenShield} onIdea={onIdea} />
          ) : (
            <p className="m-auto text-ink-muted">Loading messages</p>
          )}
          <ol ref={listRef} role="log" aria-label="Messages">
            {messages.map((message, index) => {
              const previous = messages[index - 1]
              const next = messages[index + 1]
              const date = new Date(message.createdAt)
              const newDay =
                !previous || new Date(previous.createdAt).toDateString() !== date.toDateString()
              const replyTo = replyTargetOf(message)
              return (
                <Fragment key={message.id}>
                  {newDay && (
                    <li className="mt-3 mb-1.5 text-center text-xs text-ink-muted first:mt-0">
                      {dayLabel(date)}
                    </li>
                  )}
                  <Notes notes={placed.get(index)} />
                  <MessageBubble
                    message={message}
                    timeLater={next?.mine === message.mine && sameMinute(next, message) && !placed.has(index + 1)}
                    startsGroup={newDay || previous?.mine !== message.mine || placed.has(index)}
                    quoted={replyTo ? (byId.get(replyTo) ?? null) : undefined}
                    answers={answers.get(message.id)}
                    partnerName={partner?.alias ?? 'Stranger'}
                    partnerLabel={partnerLabel}
                    canAct={status === 'active'}
                    highlighted={highlightedId === message.id}
                    handlers={allHandlers}
                  />
                </Fragment>
              )
            })}
            {historyLoaded && <Notes notes={placed.get(messages.length)} />}
          </ol>
          {status === 'active' && security.phase === 'verified' && historyLoaded && (
            <PresenceNote name={partner?.alias ?? 'Stranger'} online={partnerOnline} />
          )}
          {partnerTyping && <TypingBubble seed={avatarSeed} name={partnerLabel} />}
        </div>
      </div>
      {unseen && (
        <button
          type="button"
          onClick={() => scrollToEnd('smooth')}
          className="absolute bottom-3 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full bg-cyan px-4 text-sm font-semibold text-canvas shadow-lg shadow-black/40"
        >
          <ArrowDown aria-hidden className="size-4" />
          New message
        </button>
      )}
    </div>
  )
}
