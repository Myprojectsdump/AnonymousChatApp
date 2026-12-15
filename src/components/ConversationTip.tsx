import { useState } from 'react'
import { CONVERSATION_STARTERS } from '../lib/assets.ts'
import { DicePair } from './art/Pals.tsx'

/**
 * Something to ask. Choosing it fills the message box; it is not sent. It never changes by
 * itself, because text that moves is tiring and hard to read in time.
 */
export function ConversationTip({ onUse }: { onUse: (text: string) => void }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * CONVERSATION_STARTERS.length))
  const tip = CONVERSATION_STARTERS[index % CONVERSATION_STARTERS.length] ?? ''
  return (
    <div className="flex items-center rounded-2xl border border-line bg-surface pr-1 text-left text-sm">
      <button
        type="button"
        onClick={() => onUse(tip)}
        className="min-h-12 min-w-0 flex-1 rounded-2xl py-1.5 pl-3.5 text-left leading-snug hover:text-cyan"
      >
        <span className="block text-xs text-ink-muted">Try asking</span>
        <span key={tip} className="rise-in inline-block">
          {tip}
        </span>
      </button>
      <button
        type="button"
        aria-label="Another idea"
        title="Another idea"
        onClick={() => setIndex((value) => value + 1)}
        className="group grid size-11 shrink-0 place-items-center rounded-full"
      >
        <DicePair
          key={index}
          className="rise-in size-7 transition-[rotate] duration-300 group-hover:rotate-12 group-active:-rotate-45"
        />
      </button>
    </div>
  )
}
