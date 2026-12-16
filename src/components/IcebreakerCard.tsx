import { Check, GalleryVerticalEnd, LockKeyhole, RotateCcw } from 'lucide-react'
import type { IcebreakerAnswers } from '../lib/chatSession.ts'
import type { IcebreakerGame } from '../lib/crypto.ts'
import { describeResult, GAME_NAMES, rightAnswer, type GameCard } from '../lib/games.ts'
import { GAME_ICONS } from './gameIcons.ts'

type IcebreakerCardProps = {
  prompt: GameCard
  /** Whether this person sent the card. In 2 Truths 1 Lie, the sender's answer is the lie. */
  mine: boolean
  partnerLabel: string
  answers: IcebreakerAnswers
  canAnswer: boolean
  onAnswer: (choice: number) => void
  onRetry: (messageId: string) => void
  onPlayAgain: (game: IcebreakerGame) => void
  onShare: () => void
}

export function IcebreakerCard({
  prompt,
  mine,
  partnerLabel,
  answers,
  canAnswer,
  onAnswer,
  onRetry,
  onPlayAgain,
  onShare,
}: IcebreakerCardProps) {
  const twoTruths = prompt.game === '2t1l'
  const revealed = answers.mine !== null && answers.partner !== null
  const open = canAnswer && !answers.mine
  const right = revealed ? rightAnswer(prompt) : null
  const Icon = GAME_ICONS[prompt.game]

  function status(): string {
    if (answers.mine && answers.partner) {
      return describeResult(prompt, mine, answers.mine.choice, answers.partner.choice)
    }
    if (!canAnswer) return 'This one was never finished.'
    if (answers.mine) return `Waiting for ${partnerLabel === 'Stranger' ? 'stranger' : partnerLabel}...`
    if (twoTruths) return mine ? 'Mark your lie to start.' : 'Which one is the lie?'
    if (answers.partner) return `${partnerLabel} locked in 🔒 Your turn.`
    return 'Picks stay hidden until you both choose.'
  }

  /** The partner's pick is returned only after the reveal. */
  function labels(index: number): string[] {
    const result: string[] = []
    if (twoTruths) {
      const lie = mine ? answers.mine : answers.partner
      const guess = mine ? answers.partner : answers.mine
      if ((revealed || mine) && lie?.choice === index) {
        result.push(mine && !revealed ? 'Your lie' : 'The lie')
      }
      if ((revealed || !mine) && guess?.choice === index) result.push(mine ? 'Their guess' : 'Your guess')
      return result
    }
    if (right === index) result.push('Right')
    if (answers.mine?.choice === index) result.push('You')
    if (revealed && answers.partner?.choice === index) result.push(partnerLabel)
    return result
  }

  return (
    <section
      aria-label={GAME_NAMES[prompt.game]}
      className="w-[min(17.5rem,72vw)] rounded-2xl border border-amber/30 bg-surface p-2.5 text-left text-[max(0.9375rem,14px)] text-ink"
    >
      <p className="flex items-center gap-2 font-display text-base leading-tight font-semibold text-amber">
        <Icon aria-hidden className="size-5 shrink-0" />
        <span className={`wrap-anywhere ${prompt.game === 'riddle' ? 'text-2xl leading-none' : ''}`}>{prompt.question}</span>
      </p>
      <ul className="mt-2 grid gap-1.5">
        {prompt.options.map((option, index) => {
          const chips = labels(index)
          const isLie = twoTruths && revealed && chips.includes('The lie')
          return (
            <li key={index}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onAnswer(index)}
                className={`flex min-h-10 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl px-3 py-1.5 text-left transition-colors ${
                  isLie
                    ? 'bg-rose-strong'
                    : right === index
                      ? 'bg-[#0b6b50] text-white'
                      : chips.length > 0
                        ? 'mine-fill'
                        : 'bg-surface-raised enabled:hover:bg-line-strong'
                }`}
              >
                <span dir="auto" className="min-w-0 flex-1 basis-22 wrap-anywhere">
                  {option}
                </span>
                {chips.length > 0 && (
                  <span className="flex min-w-0 gap-1">
                    {chips.map((chip) => (
                      <span
                        key={chip}
                        className="reveal-in max-w-24 truncate rounded-full bg-white/22 px-2 py-0.5 text-xs font-semibold"
                      >
                        {chip}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <p
        key={revealed ? 'revealed' : 'hidden'}
        role="status"
        className={`mt-2 flex items-center gap-1.5 text-sm ${
          revealed ? 'reveal-in font-semibold text-amber' : 'text-ink-muted'
        }`}
      >
        {revealed ? (
          <Check aria-hidden className="size-4 shrink-0" />
        ) : (
          answers.mine && <LockKeyhole aria-hidden className="size-4 shrink-0" />
        )}
        <span className="min-w-0 flex-1">{status()}</span>
        {revealed && answers.mine?.delivery === 'sent' && (
          <button
            type="button"
            aria-label="Share Moment"
            title="Share Moment"
            onClick={onShare}
            className="tap grid size-7 shrink-0 place-items-center rounded-full text-cyan"
          >
            <GalleryVerticalEnd aria-hidden className="size-4" />
          </button>
        )}
        {revealed && canAnswer && (
          <button
            type="button"
            onClick={() => onPlayAgain(prompt.game)}
            className="tap flex min-h-7 shrink-0 items-center gap-1 rounded-full px-1.5 text-cyan hover:underline"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            Again
          </button>
        )}
      </p>
      {answers.mine?.delivery === 'failed' && (
        <p className="mt-1 text-sm text-rose-soft">
          Your pick was not sent.{' '}
          <button
            type="button"
            onClick={() => answers.mine && onRetry(answers.mine.messageId)}
            className="tap min-h-6 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </p>
      )}
    </section>
  )
}
