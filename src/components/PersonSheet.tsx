import { Ban, Check, Flag, Lock, UserMinus, UserRoundX, X } from 'lucide-react'
import { useState } from 'react'
import { APP_NAME } from '../lib/brand.ts'
import { reportPerson, type FriendLink, type SocialStore } from '../lib/social.ts'
import { avoidPerson } from '../lib/standing.ts'
import { toasts } from '../lib/toasts.ts'
import { ShieldPal } from './art/Pals.tsx'
import { Modal } from './Modal.tsx'
import { ProfileCard, type PersonRef } from './ProfileCard.tsx'
import { useShell } from './shell.ts'

const REASONS = [
  'Seems to be under 18',
  // These two beginnings are known to reports_after_insert() in supabase/migration.sql.
  'Harmful link or phishing',
  'Harassment or threats',
  'Unwanted sexual messages',
  'Hate speech',
  'Spam or scam',
  'Something else',
] as const

const MAX_NOTE_LENGTH = 500

type Stage = 'profile' | 'menu' | 'block' | 'remove' | 'report' | 'reported'

const TITLES: Record<Exclude<Stage, 'profile'>, string> = {
  menu: 'Safety',
  block: 'Block this person?',
  remove: 'Remove this friend?',
  report: 'Report this person',
  reported: 'Thank you for telling us',
}

/** A person's profile, and everything that can be done about them. */
export function PersonSheet({
  start,
  person,
  chatId,
  userId,
  link,
  online,
  social,
  onShowSecurity = null,
  onMessage = null,
  onGone,
  onClose,
}: {
  /** The profile, or straight to the safety options. */
  start: 'profile' | 'menu'
  person: PersonRef
  chatId: string
  userId: string
  link: FriendLink | null
  online: boolean | null
  social: SocialStore
  /** Opens the encryption details of the chat on screen. */
  onShowSecurity?: (() => void) | null
  /** Opens the chat with a friend. Left out while that chat is on screen. */
  onMessage?: ((chatId: string) => void) | null
  /** The person was blocked or removed, so their chat leaves the screen. */
  onGone: () => void
  onClose: () => void
}) {
  const { openSettings } = useShell()
  const [stage, setStage] = useState<Stage>(start)
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isFriend = link?.status === 'friends'

  async function run(action: () => Promise<void>) {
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

  const block = () =>
    run(async () => {
      await social.block(person.id, chatId)
      toasts.show(`${person.alias} is blocked. You will not meet again.`)
      onClose()
      onGone()
    })

  const avoid = () =>
    run(async () => {
      await avoidPerson(chatId)
      toasts.show(`You will not be matched with ${person.alias} again.`)
      onClose()
    })

  const remove = () =>
    run(async () => {
      if (link) await social.removeFriend(link.id)
      toasts.show(`${person.alias} is no longer your friend.`)
      onClose()
      onGone()
    })

  const report = () =>
    run(async () => {
      if (!reason) return
      const details = note.trim()
      await reportPerson({
        reporterId: userId,
        reportedId: person.id,
        chatId,
        reason: details ? `${reason}: ${details}` : reason,
      })
      setStage('reported')
    })

  const confirmButtons = (label: string, onConfirm: () => void) => (
    <div className="mt-5 grid grid-cols-2 gap-2">
      <button type="button" disabled={busy} onClick={() => setStage(start)} className="btn-secondary">
        Keep
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onConfirm}
        className="btn-secondary bg-rose-strong! text-white"
      >
        {label}
      </button>
    </div>
  )

  return (
    <Modal labelledBy="person-title" onClose={onClose} sheet>
      <div className="relative p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {stage === 'profile' ? (
          <>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="btn-icon absolute top-3 right-3 z-10 size-11!"
            >
              <X aria-hidden className="size-5" />
            </button>
            <ProfileCard
              person={person}
              chatId={chatId}
              link={link}
              online={online}
              social={social}
              onMessage={onMessage}
              onChangePrivacy={() => {
                onClose()
                openSettings()
              }}
            />
            <div className="mt-3 grid grid-cols-3 gap-2">
              {isFriend ? (
                <button type="button" onClick={() => setStage('remove')} className="person-action card">
                  <UserMinus aria-hidden className="size-5" />
                  Remove
                </button>
              ) : (
                <button type="button" disabled={busy} onClick={() => void avoid()} className="person-action card">
                  <UserRoundX aria-hidden className="size-5" />
                  Don’t match again
                </button>
              )}
              <button type="button" onClick={() => setStage('report')} className="person-action card">
                <Flag aria-hidden className="size-5" />
                Report
              </button>
              <button type="button" onClick={() => setStage('block')} className="person-action card text-rose-soft">
                <Ban aria-hidden className="size-5" />
                Block
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id="person-title" className="font-display text-2xl font-semibold text-balance">
                {TITLES[stage]}
              </h2>
              <p className="truncate text-sm text-ink-muted">
                <bdi>{person.alias}</bdi>
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-2 size-11!">
              <X aria-hidden className="size-5" />
            </button>
          </div>
        )}

        {stage === 'menu' && (
          <>
            <div className="mt-3 flex items-center gap-3">
              <ShieldPal className="size-18 shrink-0" />
              <p className="text-sm text-ink-muted">
                You are in charge here. You can leave, block or report at any time, and the other person is not told
                about a block or a report.
              </p>
            </div>
            <div className="mt-3 grid gap-2">
              {onShowSecurity && (
                <button type="button" onClick={onShowSecurity} className="sheet-action card">
                  <Lock aria-hidden className="size-5 text-emerald-soft" />
                  Check the encryption
                </button>
              )}
              <button type="button" onClick={() => setStage('report')} className="sheet-action card">
                <Flag aria-hidden className="size-5" />
                {isFriend ? 'Report' : 'Report Stranger'}
              </button>
              {isFriend && (
                <button type="button" onClick={() => setStage('remove')} className="sheet-action card">
                  <UserMinus aria-hidden className="size-5" />
                  Remove friend
                </button>
              )}
              {!isFriend && (
                <button type="button" disabled={busy} onClick={() => void avoid()} className="sheet-action card py-2">
                  <UserRoundX aria-hidden className="size-5 shrink-0" />
                  <span>
                    Don’t match us again
                    <span className="block text-sm font-normal text-ink-muted">This chat stays open until you skip.</span>
                  </span>
                </button>
              )}
              <button type="button" onClick={() => setStage('block')} className="sheet-action card text-rose-soft">
                <Ban aria-hidden className="size-5" />
                {isFriend ? 'Block' : 'Block Stranger'}
              </button>
            </div>
          </>
        )}

        {stage === 'block' && (
          <>
            <p className="mt-2 text-ink-muted">
              Any open chat with <bdi className="font-semibold text-ink">{person.alias}</bdi> ends now, and you
              will never be matched again. They are not told. This cannot be undone.
            </p>
            {confirmButtons('Block', () => void block())}
          </>
        )}

        {stage === 'remove' && (
          <>
            <p className="mt-2 text-ink-muted">
              Your permanent chat with <bdi className="font-semibold text-ink">{person.alias}</bdi> closes for
              both of you. You can meet and add each other again.
            </p>
            {confirmButtons('Remove', () => void remove())}
          </>
        )}

        {stage === 'report' && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void report()
            }}
          >
            <fieldset className="mt-3">
              <legend className="sr-only">Reason</legend>
              {REASONS.map((item) => (
                <label
                  key={item}
                  className="flex min-h-11 items-center gap-3 rounded-xl px-2 hover:bg-surface-raised"
                >
                  <input
                    type="radio"
                    name="reason"
                    checked={reason === item}
                    onChange={() => setReason(item)}
                    className="size-5 accent-violet"
                  />
                  {item}
                </label>
              ))}
            </fieldset>
            <label className="mt-3 block">
              <span className="field-label">What happened? (optional)</span>
              <textarea
                value={note}
                rows={3}
                maxLength={MAX_NOTE_LENGTH}
                onChange={(event) => setNote(event.target.value)}
                className="text-box w-full resize-none rounded-xl px-3.5 py-2.5 text-base"
              />
            </label>
            <p className="mt-1 text-sm text-ink-muted">
              Your messages are not included, because only the two of you can read them. The people who run{' '}
              {APP_NAME} can read this note.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => setStage(start)} className="btn-secondary">
                Back
              </button>
              <button type="submit" disabled={busy || !reason} className="btn-primary">
                Send report
              </button>
            </div>
          </form>
        )}

        {stage === 'reported' && (
          <>
            <p className="mt-2 flex items-center gap-2 text-ink-muted">
              <Check aria-hidden className="size-5 shrink-0 text-emerald-soft" />
              We have your report, and you two will not be matched again. Several reports ban a person.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Done
              </button>
              <button type="button" onClick={() => setStage('block')} className="btn-secondary text-rose-soft">
                Block
              </button>
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-soft">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
