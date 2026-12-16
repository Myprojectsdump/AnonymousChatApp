import { Ellipsis } from 'lucide-react'
import { lazy, memo, useEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react'
import type { ChatMessage, IcebreakerAnswers } from '../lib/chatSession.ts'
import { IcebreakerCard } from './IcebreakerCard.tsx'
import { LazyBoundary } from './LazyBoundary.tsx'
import { HoverBar, type MessageHandlers } from './MessageActions.tsx'
import { describeContent } from '../lib/messageText.ts'
import { vibrate } from '../lib/preferences.ts'
import { TranslatableText } from './TranslatableText.tsx'

const StickerArt = lazy(() =>
  import('./art/StickerArt.tsx').then((module) => ({ default: module.StickerArt })),
)
const ReactionLoop = lazy(() =>
  import('./art/ReactionLoop.tsx').then((module) => ({ default: module.ReactionLoop })),
)

const LONG_PRESS_MS = 400
/** More movement than this means scrolling or swiping, not pressing. */
const PRESS_SLOP_PX = 10

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

const FRESH_MS = 4_000

const PLACEHOLDERS = {
  deleted: 'This message was deleted',
  unsupported: 'This message needs a newer version of the app.',
  unverified: 'This message failed its security check, so it is not shown.',
  link: 'Hidden to protect you: this message contained a link. You can report it from the ... menu.',
} as const

/** Opens the action sheet when a finger rests on a message. */
function useLongPress(enabled: boolean, onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const origin = useRef({ x: 0, y: 0 })
  const fired = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])

  const cancel = () => clearTimeout(timer.current)
  return {
    onPointerDown(event: PointerEvent) {
      fired.current = false
      if (!enabled || event.pointerType === 'mouse' || !event.isPrimary) return
      origin.current = { x: event.clientX, y: event.clientY }
      cancel()
      timer.current = setTimeout(() => {
        fired.current = true
        vibrate(10)
        onLongPress()
      }, LONG_PRESS_MS)
    },
    onPointerMove(event: PointerEvent) {
      const { x, y } = origin.current
      if (Math.hypot(event.clientX - x, event.clientY - y) > PRESS_SLOP_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // Without this, lifting the finger would also tap whatever the sheet has put underneath it.
    onTouchEnd(event: TouchEvent) {
      if (fired.current && event.cancelable) event.preventDefault()
    },
  }
}

type MessageBubbleProps = {
  message: ChatMessage
  startsGroup: boolean
  /** More follows from the same person within the same minute, so the time waits for that. */
  timeLater: boolean
  /** The quoted message, or null when it is not in this chat. Undefined when not a reply. */
  quoted: ChatMessage | null | undefined
  answers: IcebreakerAnswers | undefined
  partnerName: string
  /** Their name in a friend DM, otherwise "Stranger". */
  partnerLabel: string
  /** The chat is active, so messages can still be changed. */
  canAct: boolean
  highlighted: boolean
  handlers: MessageHandlers
}

export const MessageBubble = memo(function MessageBubble({
  message,
  startsGroup,
  timeLater,
  quoted,
  answers,
  partnerName,
  partnerLabel,
  canAct,
  highlighted,
  handlers,
}: MessageBubbleProps) {
  const { id, mine, content, delivery, reactions } = message
  const [hovered, setHovered] = useState(false)
  // Only what has just been written makes an entrance, and not the history of the chat.
  const [fresh] = useState(() => Math.abs(Date.now() - Date.parse(message.createdAt)) < FRESH_MS)
  const isPlaceholder =
    content.type === 'deleted' ||
    content.type === 'unsupported' ||
    content.type === 'unverified' ||
    content.type === 'link'
  const actionable = canAct && delivery === 'sent' && !isPlaceholder
  const longPress = useLongPress(actionable, () => handlers.onOpenMenu(id))

  const bare =
    content.type === 'sticker' || content.type === 'gif' || content.type === 'icebreaker_prompt'
  const tail = startsGroup ? (mine ? 'rounded-tr-sm' : 'rounded-tl-sm') : ''

  const time = timeFormat.format(new Date(message.createdAt))
  const edited = message.isEdited && content.type === 'text'
  const note = [edited && '(edited)', delivery === 'sending' ? 'Sending' : !timeLater && time].filter(Boolean).join(' ')
  const corner = note && (
    <>
      {/* As wide as the note, and it wraps to a new line when there is no room for it. */}
      <span aria-hidden className="inline-block h-px" style={{ width: `${note.length * 6 + 8}px` }} />
      <span className={`bubble-time ${mine ? 'text-[#bdb4e0]' : 'text-ink-muted'}`}>{note}</span>
    </>
  )

  function body() {
    switch (content.type) {
      case 'text':
        // Always a plain React text node, so a stranger's message can never become markup.
        return mine ? (
          <p dir="auto" className="wrap-anywhere whitespace-pre-wrap">
            {content.text}
            {corner}
          </p>
        ) : (
          <TranslatableText key={content.text} text={content.text}>
            {corner}
          </TranslatableText>
        )
      case 'sticker': {
        const label = <span className="text-sm text-ink-muted italic">Sticker: {content.alt}</span>
        return (
          <LazyBoundary loading={<span className="block size-22 sm:size-28" />} failed={label}>
            <StickerArt stickerId={content.stickerId} alt={content.alt} className="size-22 sm:size-28" />
          </LazyBoundary>
        )
      }
      case 'gif': {
        const label = <span className="text-sm text-ink-muted italic">GIF: {content.label}</span>
        return (
          <LazyBoundary loading={<span className="block h-30 w-40 sm:h-36 sm:w-48" />} failed={label}>
            <ReactionLoop gifId={content.gifId} label={content.label} className="w-40 sm:w-48" />
          </LazyBoundary>
        )
      }
      case 'icebreaker_prompt':
        return (
          <IcebreakerCard
            prompt={content}
            mine={mine}
            partnerLabel={partnerLabel}
            answers={answers ?? { mine: null, partner: null }}
            canAnswer={canAct && delivery === 'sent'}
            onAnswer={(choice) => handlers.onAnswer(id, choice)}
            onRetry={handlers.onRetry}
            onPlayAgain={handlers.onPlayAgain}
            onShare={() => handlers.onShare(id)}
          />
        )
      case 'icebreaker_answer':
        return null // Folded into its card before it gets here.
      default:
        return (
          <p dir="auto" className="text-sm italic opacity-80">
            {PLACEHOLDERS[content.type]}
          </p>
        )
    }
  }

  return (
    <li
      data-message-id={id}
      className={`group flex flex-col ${mine ? 'items-end' : 'items-start'} ${
        startsGroup ? 'mt-4' : bare ? 'mt-3' : 'mt-1.5'
      } ${bare || reactions.length > 0 ? 'mb-3' : ''}`}
    >
      <div
        onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        {...longPress}
        onContextMenu={(event) => {
          // On touch screens the system menu would cover the action sheet.
          if (actionable && window.matchMedia('(pointer: coarse)').matches) event.preventDefault()
        }}
        className={`relative flex max-w-[min(80%,34rem)] items-center pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none] ${fresh ? (mine ? 'pop-mine' : 'pop-theirs') : ''}`}
      >
        {actionable && (
          // Invisible until focused: the mouse has the hover bar and touch has the long press,
          // while keyboards and screen readers open the same actions from here.
          <button
            type="button"
            aria-label="Message actions"
            onClick={() => handlers.onOpenMenu(id)}
            className={`absolute bottom-0 -z-10 grid size-8 place-items-center rounded-full bg-surface-raised text-ink-muted opacity-0 focus-visible:z-10 focus-visible:opacity-100 ${
              mine ? 'right-full' : 'left-full'
            }`}
          >
            <Ellipsis aria-hidden className="size-5" />
          </button>
        )}
        <div className={`flex min-w-0 flex-col ${mine ? 'items-end' : 'items-start'}`}>
          <span className="sr-only">{mine ? 'You: ' : `${partnerLabel}: `}</span>
          {quoted !== undefined && (
            <button
              type="button"
              disabled={!quoted}
              aria-label="Go to the original message"
              onClick={() => quoted && handlers.onJumpTo(quoted.id)}
              className="mb-1 max-w-full rounded-xl border-l-3 border-cyan/70 bg-surface px-3 py-1 text-left text-xs"
            >
              <span className="block truncate font-semibold text-cyan">
                {quoted ? (quoted.mine ? 'You' : <bdi>{partnerName}</bdi>) : 'Reply'}
              </span>
              <span dir="auto" className="block truncate text-ink-muted">
                {quoted ? describeContent(quoted.content) : 'Message not available'}
              </span>
            </button>
          )}
          <div
            className={`transition-shadow duration-500 ${highlighted ? 'ring-3 ring-cyan ring-offset-4 ring-offset-canvas' : ''} ${
              bare
                ? 'rounded-2xl'
                : `bubble ${tail} ${
                    isPlaceholder
                      ? 'border border-line-strong text-ink-muted'
                      : mine
                        ? 'mine-fill'
                        : 'theirs-fill'
                  }`
            }`}
          >
            {body()}
            {content.type !== 'text' && note && (
              <p className="mt-0.5 text-right text-[max(0.6875rem,11px)] text-ink-muted">{note}</p>
            )}
          </div>
        </div>
        {hovered && actionable && <HoverBar message={message} answers={answers} handlers={handlers} />}
      </div>

      {reactions.length > 0 && (
        <ul aria-label="Reactions" className={`${bare && note ? 'mt-0.5' : '-mt-1'} flex flex-wrap gap-1 px-1.5`}>
          {reactions.map(({ emoji, count, mine: reacted }) => (
            <li key={emoji}>
              <button
                type="button"
                disabled={!canAct}
                aria-pressed={reacted}
                aria-label={`${emoji} ${count}`}
                onClick={() => handlers.onReact(id, emoji)}
                className={`tap tap-down reveal-in flex min-h-7 items-center gap-1 rounded-full border px-2 text-sm leading-none tabular-nums ${
                  reacted ? 'border-violet bg-violet-deep text-white' : 'border-line-strong bg-surface'
                }`}
              >
                <span>{emoji}</span>
                {count}
              </button>
            </li>
          ))}
        </ul>
      )}

      {delivery === 'failed' && (
        <p className="mt-1 text-sm text-rose-soft">
          Not sent.{' '}
          <button
            type="button"
            onClick={() => handlers.onRetry(id)}
            className="tap min-h-6 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </p>
      )}
    </li>
  )
})
