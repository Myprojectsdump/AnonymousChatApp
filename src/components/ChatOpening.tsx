import { Lock, LockOpen } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { ChatState } from '../lib/chatSession.ts'
import { TONIGHT_TAG, interestLabel, promptAt } from '../lib/dailyPrompts.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { ConversationTip } from './ConversationTip.tsx'

/** Confetti from the moment the two faces touch. */
const SPARKS = [
  [-96, -62, '#4cd7f0'],
  [-70, 48, '#ffc94d'],
  [-38, -96, '#ff8fab'],
  [-14, 74, '#a98bff'],
  [22, -104, '#34d399'],
  [46, 66, '#4cd7f0'],
  [74, -78, '#ffc94d'],
  [104, 20, '#ff8fab'],
] as const

/** Both faces, the first time two people meet. They fly in from the sides and bump. */
function MatchedPair({ partnerSeed }: { partnerSeed: string }) {
  const { profile } = useStore(appFlow)
  return (
    <div aria-hidden className="relative mb-3 flex items-end">
      {SPARKS.map(([x, y, color]) => (
        <span
          key={x}
          className="spark"
          style={{ '--x': `${x}px`, '--y': `${y}px`, backgroundColor: color } as CSSProperties}
        />
      ))}
      <div className="fly-in" style={{ '--from': '-38vw', '--tilt': '-50deg' } as CSSProperties}>
        <BubbleAvatar seed={partnerSeed} cheerful className="size-20" />
      </div>
      <div className="fly-in -ml-2" style={{ '--from': '38vw', '--tilt': '50deg' } as CSSProperties}>
        <BubbleAvatar seed={profile.avatarSeed} flipped excited className="size-15" />
      </div>
      <span className="reveal-in absolute -top-3 left-[52%] text-2xl [animation-delay:380ms] [animation-fill-mode:backwards]">
        💗
      </span>
    </div>
  )
}

function SecurityNote({ security, onOpen }: { security: ChatState['security']; onOpen: () => void }) {
  if (security.phase === 'checking') {
    return <p className="text-sm text-ink-muted">Checking encryption keys</p>
  }
  if (security.phase !== 'verified') {
    return (
      <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-soft">
        <LockOpen aria-hidden className="size-4" />
        Not secure
      </p>
    )
  }
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      title="Compare these four with your partner"
      onClick={onOpen}
      className="flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-emerald-soft transition-colors hover:bg-emerald/12"
    >
      <Lock aria-hidden className="size-3.5" />
      End-to-end encrypted
      <span data-testid="fingerprint" className="text-base tracking-wider">
        {security.fingerprint.emojis.join('')}
      </span>
    </button>
  )
}

/** How the chat began: what the two have in common, and proof that it is private. */
export function ChatOpening({
  state,
  fresh,
  onOpenShield,
  onIdea,
}: {
  state: ChatState
  /** Nobody has written anything yet. */
  fresh: boolean
  onOpenShield: () => void
  onIdea: (text: string) => void
}) {
  const { partner, sharedInterests, security, createdAt } = state
  // From the moment of the match, so that both see the same one, even around midnight.
  const tonight =
    createdAt && sharedInterests.includes(TONIGHT_TAG) ? promptAt(Date.parse(createdAt)).question : null
  return (
    <div className="m-auto flex w-full max-w-md flex-col items-center py-4 text-center">
      {fresh && (
        <>
          <MatchedPair partnerSeed={partner?.avatarSeed ?? state.chatId} />
          <p className="font-display text-2xl font-semibold text-balance">
            You found <bdi>{partner?.alias ?? 'a stranger'}</bdi>! <span aria-hidden>🎉</span>
          </p>
        </>
      )}
      {sharedInterests.length > 0 && (
        <div className={fresh ? 'mt-3' : ''}>
          <p className="text-sm text-ink-muted">You both like</p>
          <ul aria-label="Interests you share" className="mt-1.5 flex flex-wrap justify-center gap-1.5">
            {sharedInterests.map((tag) => (
              <li
                key={tag}
                className="max-w-full truncate rounded-full bg-cyan/15 px-3.5 py-1 text-sm font-semibold text-cyan"
              >
                {interestLabel(tag)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-1">
        <SecurityNote security={security} onOpen={onOpenShield} />
      </div>
      {fresh && (
        <>
          <p className="mt-1 max-w-xs text-sm text-ink-muted">
            This chat stays open until one of you skips, even if you close the app.
          </p>
          {state.status === 'active' && security.phase === 'verified' && (
            <div className="mt-4 w-full max-w-sm">
              <ConversationTip key={tonight} first={tonight} onUse={onIdea} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
