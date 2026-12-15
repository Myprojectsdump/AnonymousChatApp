import { Check, Dices, Pencil, Reply, SendHorizontal, Smile, X, type LucideIcon } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { MAX_MESSAGE_LENGTH, type ChatMessage } from '../lib/chatSession.ts'
import { describeContent } from '../lib/messageText.ts'

const COUNTER_FROM = MAX_MESSAGE_LENGTH - 200
const ICEBREAKER_COMMAND = '/icebreaker'

export type ComposerMode = { kind: 'reply' | 'edit'; message: ChatMessage } | null

/** Inside the message box, at its end. */
function PanelButton({
  icon: Icon,
  label,
  open,
  className = '',
  ...rest
}: {
  icon: LucideIcon
  label: string
  open: boolean
  disabled: boolean
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={open}
      className={`grid h-11 w-10 shrink-0 place-items-center rounded-full text-ink-muted transition-colors last:mr-1 hover:text-cyan disabled:opacity-50 aria-expanded:text-cyan ${className}`}
      {...rest}
    >
      <Icon aria-hidden className="size-5.5" />
    </button>
  )
}

type ComposerProps = {
  disabled: boolean
  mode: ComposerMode
  partnerName: string
  /** Something to write about, chosen elsewhere. A new object puts it into the box, unsent. */
  idea: { text: string } | null
  /** Which half of the panel above the box is open. */
  panel: 'stickers' | 'games' | null
  onSend: (text: string, replyToId: string | null) => boolean
  /** Rejects when the edit was not saved. The text then stays in the composer. */
  onSaveEdit: (messageId: string, text: string) => Promise<void>
  /** Before the message box. */
  leading: ReactNode
  onCancelMode: () => void
  onTyping: (typing: boolean) => void
  onTogglePanel: (panel: 'stickers' | 'games') => void
  onOpenIcebreaker: () => void
}

export function Composer({
  disabled,
  mode,
  partnerName,
  idea,
  panel,
  onSend,
  onSaveEdit,
  leading,
  onCancelMode,
  onTyping,
  onTogglePanel,
  onOpenIcebreaker,
}: ComposerProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // An unsent draft survives while another message is being edited.
  const [draft, setDraft] = useState('')
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const editing = mode?.kind === 'edit' ? mode.message : null
  const originalText = editing?.content.type === 'text' ? editing.content.text : ''
  const value = editing ? (edit?.id === editing.id ? edit.text : originalText) : draft
  const length = value.trim().length
  const tooLong = length > MAX_MESSAGE_LENGTH
  const canSend = !disabled && !saving && length > 0 && !tooLong
  const modeKey = mode ? `${mode.kind}:${mode.message.id}` : null

  // Grow with the text. CSS max-height takes over once it gets tall.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    const fit = () => {
      input.style.height = 'auto'
      input.style.height = `${input.scrollHeight}px`
    }
    fit()
    // A turned phone, or a Skip button that asks again, changes how the text wraps.
    let width = input.clientWidth
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return
      width = input.clientWidth
      fit()
    })
    observer.observe(input)
    return () => observer.disconnect()
  }, [value])

  const [seenIdea, setSeenIdea] = useState(idea)
  if (seenIdea !== idea) {
    setSeenIdea(idea)
    if (idea) setDraft(idea.text)
  }
  useEffect(() => {
    if (idea) inputRef.current?.focus()
  }, [idea])

  // Start every edit from the saved text, not from an earlier, abandoned attempt.
  const [seenModeKey, setSeenModeKey] = useState(modeKey)
  if (seenModeKey !== modeKey) {
    setSeenModeKey(modeKey)
    setEdit(null)
    setEditError(null)
  }

  useEffect(() => {
    const input = inputRef.current
    if (!modeKey || !input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }, [modeKey])

  function change(text: string) {
    if (editing) {
      setEdit({ id: editing.id, text })
      return
    }
    setDraft(text)
    onTyping(text.trim().length > 0)
  }

  async function submit() {
    if (!canSend) return
    if (editing) {
      setSaving(true)
      setEditError(null)
      try {
        await onSaveEdit(editing.id, value)
        onCancelMode()
      } catch (error) {
        setEditError(error instanceof Error ? error.message : String(error))
      } finally {
        setSaving(false)
      }
    } else if (value.trim().toLowerCase() === ICEBREAKER_COMMAND) {
      change('')
      onOpenIcebreaker()
      return
    } else if (onSend(value, mode?.message.id ?? null)) {
      setDraft('')
      onCancelMode()
    }
    inputRef.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void submit()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="mx-auto chat-width"
    >
      {mode && (
        <div className="reveal-in mb-2 flex items-center gap-3 rounded-xl border-l-3 border-cyan bg-surface-raised py-1.5 pr-1 pl-3">
          {editing ? (
            <Pencil aria-hidden className="size-4 shrink-0 text-cyan" />
          ) : (
            <Reply aria-hidden className="size-4 shrink-0 text-cyan" />
          )}
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-semibold text-cyan">
              {editing ? 'Editing message' : mode.message.mine ? 'Reply to yourself' : `Reply to ${partnerName}`}
            </p>
            <p dir="auto" className="truncate text-ink-muted">
              {describeContent(mode.message.content)}
            </p>
          </div>
          <button
            type="button"
            aria-label={editing ? 'Cancel editing' : 'Cancel reply'}
            onClick={onCancelMode}
            className="btn-icon"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      )}
      {editError && (
        <p role="alert" className="mb-2 text-sm text-rose-soft">
          The edit was not saved. {editError}
        </p>
      )}

      {length >= COUNTER_FROM && (
        <p
          role="status"
          className={`mb-1.5 text-right text-sm tabular-nums ${tooLong ? 'text-rose-soft' : 'text-ink-muted'}`}
        >
          {tooLong
            ? `${length - MAX_MESSAGE_LENGTH} characters too long`
            : `${MAX_MESSAGE_LENGTH - length} characters left`}
        </p>
      )}
      {/* One slim row. Everything that is not writing, sending or leaving waits behind the smile. */}
      <div className="flex items-end gap-2">
        {!editing && leading}
        <div className="flex min-w-0 flex-1 items-end rounded-[1.4375rem] border border-line-strong bg-surface transition-colors focus-within:border-violet">
          <textarea
            ref={inputRef}
            rows={1}
            value={value}
            disabled={disabled}
            readOnly={saving}
            aria-label="Message"
            placeholder="Write a message..."
            enterKeyHint="send"
            onChange={(event) => change(event.target.value)}
            onKeyDown={handleKeyDown}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2.5 pl-4 text-base leading-6 outline-none placeholder:truncate placeholder:text-ink-muted disabled:opacity-50"
          />
          {!editing && (
            <>
              <PanelButton
                icon={Dices}
                label="Games"
                open={panel === 'games'}
                disabled={disabled}
                onClick={() => onTogglePanel('games')}
                // While writing on a phone, the words need the room more.
                className={length > 0 ? 'max-sm:hidden' : ''}
              />
              <PanelButton
                icon={Smile}
                label="Stickers and GIFs"
                open={panel === 'stickers'}
                disabled={disabled}
                onClick={() => onTogglePanel('stickers')}
              />
            </>
          )}
        </div>
        {length > 0 && (
          <button
            type="submit"
            disabled={!canSend}
            aria-label={editing ? 'Save edit' : 'Send'}
            title={editing ? 'Save edit' : 'Send'}
            // Keeps the phone keyboard open when Send is tapped.
            onPointerDown={(event) => event.preventDefault()}
            className="violet-fill reveal-in mb-px grid size-11 shrink-0 place-items-center overflow-hidden rounded-full disabled:bg-surface-raised disabled:bg-none disabled:text-ink-muted"
          >
            {editing ? <Check aria-hidden className="size-5" /> : <SendHorizontal aria-hidden className="size-5" />}
          </button>
        )}
      </div>
    </form>
  )
}
