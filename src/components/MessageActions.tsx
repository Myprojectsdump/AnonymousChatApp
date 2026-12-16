import { Copy, GalleryVerticalEnd, Pencil, Reply, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { REACTION_EMOJIS, type ChatMessage, type IcebreakerAnswers, type ReactionEmoji } from '../lib/chatSession.ts'
import type { IcebreakerGame } from '../lib/crypto.ts'
import { canShareMoment, describeContent } from '../lib/messageText.ts'
import { Modal } from './Modal.tsx'

/** Stable callbacks, so that memoised bubbles do not re-render. */
export type MessageHandlers = {
  onReact: (messageId: string, emoji: ReactionEmoji) => void
  onReply: (messageId: string) => void
  onEdit: (messageId: string) => void
  onDelete: (messageId: string) => void
  onOpenMenu: (messageId: string) => void
  onJumpTo: (messageId: string) => void
  onRetry: (messageId: string) => void
  onAnswer: (promptId: string, choice: number) => void
  onPlayAgain: (game: IcebreakerGame) => void
  onShare: (messageId: string) => void
}

type ActionsProps = {
  message: ChatMessage
  /** Only for a game card. */
  answers: IcebreakerAnswers | undefined
  handlers: MessageHandlers
}

function hasReacted(message: ChatMessage, emoji: ReactionEmoji): boolean {
  return message.reactions.some((reaction) => reaction.emoji === emoji && reaction.mine)
}

/** Floating bar shown beside a message while the mouse is over it. */
export function HoverBar({ message, answers, handlers }: ActionsProps) {
  const [confirming, setConfirming] = useState(false)
  const editable = message.mine && message.content.type === 'text'

  return (
    <div
      className={`absolute -top-10 z-10 flex items-center rounded-full border border-line-strong bg-surface p-1 shadow-lg shadow-black/50 ${
        message.mine ? 'right-0' : 'left-0'
      }`}
    >
      {confirming ? (
        <>
          <p className="pr-2 pl-3 text-sm whitespace-nowrap">Delete for both?</p>
          <button
            type="button"
            onClick={() => handlers.onDelete(message.id)}
            className="min-h-8 rounded-full bg-rose-strong px-3 text-sm font-semibold text-white"
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-8 rounded-full px-3 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            Keep
          </button>
        </>
      ) : (
        <>
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`React with ${emoji}`}
              aria-pressed={hasReacted(message, emoji)}
              onClick={() => handlers.onReact(message.id, emoji)}
              className="grid size-8 place-items-center rounded-full text-lg leading-none transition-transform hover:scale-125 aria-pressed:bg-violet-strong"
            >
              {emoji}
            </button>
          ))}
          <span aria-hidden className="mx-1 h-5 w-px bg-line-strong" />
          <button
            type="button"
            aria-label="Reply"
            title="Reply"
            onClick={() => handlers.onReply(message.id)}
            className="hover-action"
          >
            <Reply aria-hidden className="size-4" />
          </button>
          {canShareMoment(message, answers) && (
            <button
              type="button"
              aria-label="Share Moment"
              title="Share Moment"
              onClick={() => handlers.onShare(message.id)}
              className="hover-action"
            >
              <GalleryVerticalEnd aria-hidden className="size-4" />
            </button>
          )}
          {editable && (
            <button
              type="button"
              aria-label="Edit"
              title="Edit"
              onClick={() => handlers.onEdit(message.id)}
              className="hover-action"
            >
              <Pencil aria-hidden className="size-4" />
            </button>
          )}
          {message.mine && (
            <button
              type="button"
              aria-label="Delete"
              title="Delete for both"
              onClick={() => setConfirming(true)}
              className="hover-action"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** The same actions for touch screens, the keyboard and screen readers. */
export function ActionSheet({ message, answers, handlers, onClose }: ActionsProps & { onClose: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const { content, mine } = message
  const text = content.type === 'text' ? content.text : null

  function run(action: () => void) {
    onClose()
    action()
  }

  return (
    <Modal labelledBy="actions-title" onClose={onClose} sheet>
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h2 id="actions-title" className="sr-only">
          Message actions
        </h2>
        {confirming ? (
          <>
            <span aria-hidden className="mx-auto mt-1 grid size-14 place-items-center rounded-full bg-rose-strong/25 text-rose-soft">
              <Trash2 className="size-6" />
            </span>
            <p className="mt-3 px-2 text-center font-display text-xl font-semibold">Delete for both of you?</p>
            <p className="mt-1 px-2 text-center text-balance text-ink-muted">
              It disappears from this device, your stranger’s device and the server.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirming(false)} className="btn-secondary">
                Keep
              </button>
              <button
                type="button"
                onClick={() => run(() => handlers.onDelete(message.id))}
                className="btn-secondary bg-rose-strong! text-white"
              >
                Delete
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between rounded-full border border-line bg-canvas p-1.5">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`React with ${emoji}`}
                  aria-pressed={hasReacted(message, emoji)}
                  onClick={() => run(() => handlers.onReact(message.id, emoji))}
                  className="grid size-12 place-items-center rounded-full text-2xl leading-none aria-pressed:bg-violet-strong"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <p dir="auto" className="mt-3 truncate px-3 text-sm text-ink-muted">
              {describeContent(content)}
            </p>
            <div className="mt-1 grid">
              <button type="button" onClick={() => run(() => handlers.onReply(message.id))} className="sheet-action">
                <Reply aria-hidden className="size-5" />
                Reply
              </button>
              {canShareMoment(message, answers) && (
                <button type="button" onClick={() => run(() => handlers.onShare(message.id))} className="sheet-action">
                  <GalleryVerticalEnd aria-hidden className="size-5" />
                  Share Moment
                </button>
              )}
              {text !== null && (
                <button
                  type="button"
                  onClick={() => run(() => void navigator.clipboard.writeText(text).catch(() => undefined))}
                  className="sheet-action"
                >
                  <Copy aria-hidden className="size-5" />
                  Copy text
                </button>
              )}
              {mine && text !== null && (
                <button type="button" onClick={() => run(() => handlers.onEdit(message.id))} className="sheet-action">
                  <Pencil aria-hidden className="size-5" />
                  Edit
                </button>
              )}
              {mine && (
                <button type="button" onClick={() => setConfirming(true)} className="sheet-action text-rose-soft">
                  <Trash2 aria-hidden className="size-5" />
                  Delete for both
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
