import { Check, Mars, Send, Venus, X, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { APP_NAME } from '../lib/brand.ts'
import { premium } from '../lib/premium.ts'
import { formatUntil } from '../lib/time.ts'
import { shareInvite } from '../lib/topicLink.ts'
import { CrownPal } from './art/Pals.tsx'
import { Modal } from './Modal.tsx'

function InviteSlot({ icon: Icon, name, done }: { icon: LucideIcon; name: string; done: boolean }) {
  return (
    <li
      className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3.5 text-center transition-colors ${
        done ? 'border-emerald/60 bg-emerald/12' : 'border-dashed border-line-strong'
      }`}
    >
      <span
        className={`grid size-11 place-items-center rounded-full ${
          done ? 'bg-emerald text-canvas' : 'bg-surface-raised text-ink-muted'
        }`}
      >
        {done ? <Check aria-hidden className="reveal-in size-6" /> : <Icon aria-hidden className="size-6" />}
      </span>
      <span className="font-semibold">{name}</span>
      <span className={`text-sm ${done ? 'text-emerald-soft' : 'text-ink-muted'}`}>{done ? 'Joined' : 'Not yet'}</span>
    </li>
  )
}

/** What Premium is, how far this user is, and the link that earns it. */
export function PremiumSheet({ onClose }: { onClose: () => void }) {
  const { until, men, women, waiting, rewardDays, inviteCode } = useStore(premium)
  useEffect(() => void premium.refresh(), [])
  return (
    <Modal labelledBy="premium-title" onClose={onClose} sheet>
      <div className="relative p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
        <button type="button" aria-label="Close" onClick={onClose} className="btn-icon absolute top-3 right-3 size-11!">
          <X aria-hidden className="size-5" />
        </button>
        <CrownPal className="mx-auto h-24 low:h-16" />
        <h2 id="premium-title" className="mt-2 font-display text-2xl font-semibold text-balance">
          {until ? 'You have Premium' : 'Choose who you meet'}
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-balance text-ink-muted">
          {until ? (
            <>
              Pick men, women or non-binary people until <strong className="text-ink">{formatUntil(until)}</strong>. New
              invites add more days.
            </>
          ) : (
            `On ${APP_NAME}, every match is a surprise. Premium lets you pick men, women or non-binary people.`
          )}
        </p>

        <h3 className="mt-5 font-semibold">
          Invite a man and a woman, get {rewardDays} days{until ? ' more' : ' free'}
        </h3>
        <ul className="mt-3 grid grid-cols-2 gap-2.5">
          <InviteSlot icon={Mars} name="A man" done={men > 0} />
          <InviteSlot icon={Venus} name="A woman" done={women > 0} />
        </ul>
        <p role="status" className="mx-auto mt-3 max-w-sm text-sm text-balance text-ink-muted">
          {waiting > 0
            ? `${waiting === 1 ? 'One friend has' : `${waiting} friends have`} joined. It counts after their first real chat with a stranger.`
            : 'A friend counts once they are new here and have had a real chat with a stranger.'}
        </p>
        <button
          type="button"
          disabled={!inviteCode}
          onClick={() => void shareInvite()}
          className="btn-primary mt-4 w-full"
        >
          <Send aria-hidden className="size-5" />
          Invite friends
        </button>
      </div>
    </Modal>
  )
}
