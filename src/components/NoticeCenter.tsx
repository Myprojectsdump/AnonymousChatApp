import { Bell, Check, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import { listNotices, notices } from '../lib/notices.ts'
import type { FriendLink, SocialStore } from '../lib/social.ts'
import { formatListTime } from '../lib/time.ts'
import { LoveLetter } from './art/Pals.tsx'
import { Modal } from './Modal.tsx'
import { Face, type ShowPerson } from './PersonFace.tsx'
import { useShell } from './shell.ts'

/** The bell in the headers. The number counts what has not been looked at yet. */
export function NoticeButton({ className = '' }: { className?: string }) {
  const { newNotices, openNotices } = useShell()
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={newNotices > 0 ? `Notifications, ${newNotices} new` : 'Notifications'}
      title="Friend requests and answers"
      onClick={(event) => openNotices(event.currentTarget.getBoundingClientRect())}
      className={`btn-icon relative size-11! ${newNotices > 0 ? 'text-ink!' : ''} ${className}`}
    >
      <Bell key={newNotices} aria-hidden className={`size-5.5 ${newNotices > 0 ? 'bell-ring' : ''}`} />
      {newNotices > 0 && (
        <span
          aria-hidden
          data-testid="new-notices"
          className="reveal-in absolute top-0 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-rose-strong px-1 text-xs font-semibold text-white tabular-nums"
        >
          {newNotices > 99 ? '99+' : newNotices}
        </span>
      )}
    </button>
  )
}

function NoticeRow({
  link,
  kind,
  at,
  isNew,
  social,
  onAccepted,
  onOpenChat,
  onShowPerson,
}: {
  link: FriendLink
  kind: 'request' | 'accepted' | 'answered'
  at: string
  isNew: boolean
  social: SocialStore
  onAccepted: (link: FriendLink) => void
  onOpenChat: (chatId: string) => void
  onShowPerson: ShowPerson
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { person, dmChatId, originChatId } = link

  async function run(action: () => Promise<unknown>) {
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

  return (
    <li className={`rounded-2xl pr-3 pb-3 ${isNew ? 'bg-violet/14' : 'bg-surface-raised/60'}`}>
      <div className="flex items-center gap-2">
        <Face person={person} online={false} onShow={() => onShowPerson(person, dmChatId ?? originChatId)} />
        <p className="min-w-0 flex-1 pt-2 leading-snug wrap-anywhere">
          <bdi className="font-semibold">{person.alias}</bdi>{' '}
          {kind === 'request'
            ? 'wants to be friends'
            : kind === 'accepted'
              ? 'accepted your friend request'
              : 'and you are friends now'}
          <span className="block text-sm text-ink-muted">{formatListTime(at)}</span>
        </p>
      </div>
      <div className="mt-1 flex gap-2 pl-18">
        {kind === 'request' ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => social.decline(link.id))}
              className="btn-secondary min-h-11! flex-1 text-sm"
            >
              <X aria-hidden className="size-4" />
              Decline
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  if (await appFlow.acceptRequest(link.id)) onAccepted(link)
                })
              }
              className="btn-primary min-h-11! flex-1 text-sm"
            >
              <Check aria-hidden className="size-4" />
              Accept
            </button>
          </>
        ) : (
          dmChatId && (
            <button
              type="button"
              onClick={() => onOpenChat(dmChatId)}
              className="btn-primary min-h-11! flex-1 text-sm"
            >
              Go to chat
            </button>
          )
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 pl-4 text-sm text-rose-soft">
          {error}
        </p>
      )}
    </li>
  )
}

/** A sheet on phones; on wider screens it hangs from the bell. */
export function NoticeCenter({
  anchor,
  social,
  onOpenChat,
  onShowPerson,
  onClose,
}: {
  anchor: DOMRect
  social: SocialStore
  onOpenChat: (chatId: string) => void
  onShowPerson: ShowPerson
  onClose: () => void
}) {
  const { links } = useStore(social)
  const state = useStore(notices)
  const list = listNotices(state, links)
  // What was new when the list opened stays marked while it is open.
  const [seenBefore] = useState(() => new Set(state.seen))
  /** Accepted from here. They stay in place, so the chat is one tap away. */
  const [answered, setAnswered] = useState<readonly { id: string; at: string }[]>([])
  const friendsNow = answered.flatMap(({ id, at }) => {
    const link = [...links.values()].find((item) => item.id === id)
    return link?.status === 'friends' ? [{ link, at }] : []
  })

  const keys = list.map((notice) => notice.key).join(' ')
  const shownKeys = useRef<string | null>(null)
  useEffect(() => {
    if (!keys || shownKeys.current === keys) return
    shownKeys.current = keys
    notices.markSeen(keys.split(' '))
  }, [keys])

  return (
    <div
      className="contents"
      style={
        {
          '--from-top': `${Math.round(anchor.bottom + 8)}px`,
          '--from-right': `${Math.max(12, Math.round(window.innerWidth - anchor.right))}px`,
        } as CSSProperties
      }
    >
      <Modal
        labelledBy="notices-title"
        onClose={onClose}
        sheet
        className="sm:mt-(--from-top) sm:mr-(--from-right) sm:max-h-[min(36rem,calc(100dvh-var(--from-top)-1rem))] sm:w-96 sm:origin-top-right"
      >
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between pl-1">
            <h2 id="notices-title" className="font-display text-xl font-semibold">
              Notifications
            </h2>
            <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-1 size-11!">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {list.length + friendsNow.length === 0 ? (
            <div className="px-4 pt-2 pb-6 text-center">
              <LoveLetter className="mx-auto h-20" />
              <p className="mt-3 font-semibold">Nothing new</p>
              <p className="mt-1 text-sm text-balance text-ink-muted">
                Friend requests you get, and answers to the ones you send, show up here.
              </p>
            </div>
          ) : (
            <ul className="mt-2 grid gap-2">
              {friendsNow.map(({ link, at }) => (
                <NoticeRow
                  key={link.id}
                  link={link}
                  kind="answered"
                  at={at}
                  isNew
                  social={social}
                  onAccepted={() => undefined}
                  onOpenChat={onOpenChat}
                  onShowPerson={onShowPerson}
                />
              ))}
              {list.map(({ key, kind, link, at }) => (
                <NoticeRow
                  key={key}
                  link={link}
                  kind={kind}
                  at={at}
                  isNew={!seenBefore.has(key)}
                  social={social}
                  onAccepted={({ id }) =>
                    setAnswered((items) => [{ id, at: new Date().toISOString() }, ...items])
                  }
                  onOpenChat={onOpenChat}
                  onShowPerson={onShowPerson}
                />
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  )
}
