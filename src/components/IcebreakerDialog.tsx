import { Shuffle, X } from 'lucide-react'
import { useState } from 'react'
import { ICEBREAKER_LIMITS, TWO_TRUTHS_PRESETS, WOULD_YOU_RATHER } from '../lib/assets.ts'
import type { MessageBody } from '../lib/crypto.ts'
import { Modal } from './Modal.tsx'
import { SlidingPill } from './SlidingPill.tsx'

type Prompt = Extract<MessageBody, { type: 'icebreaker_prompt' }>

const GAMES = [
  ['wyr', 'Would You Rather'],
  ['2t1l', '2 Truths 1 Lie'],
] as const

/** Any other index, so that shuffling never shows the same card twice in a row. */
function shuffleIndex(length: number, current: number): number {
  return (current + 1 + Math.floor(Math.random() * (length - 1))) % length
}

export function IcebreakerDialog({
  start,
  onSendWyr,
  onSendTwoTruths,
  onClose,
}: {
  /** The game to show first. */
  start: 'wyr' | '2t1l'
  onSendWyr: (prompt: Prompt) => void
  onSendTwoTruths: (prompt: Prompt, lieIndex: number) => void
  onClose: () => void
}) {
  const [game, setGame] = useState(start)
  const [promptIndex, setPromptIndex] = useState(() =>
    Math.floor(Math.random() * WOULD_YOU_RATHER.length),
  )
  const [presetIndex, setPresetIndex] = useState(-1)
  const [statements, setStatements] = useState(['', '', ''])
  const [lie, setLie] = useState<number | null>(null)

  const prompt = WOULD_YOU_RATHER[promptIndex]
  const cleaned = statements.map((statement) => statement.trim())
  const ready = lie !== null && cleaned.every(Boolean)

  function usePreset() {
    const next = presetIndex < 0 ? 0 : shuffleIndex(TWO_TRUTHS_PRESETS.length, presetIndex)
    const preset = TWO_TRUTHS_PRESETS[next]
    if (!preset) return
    setPresetIndex(next)
    setStatements([...preset.statements])
    setLie(null)
  }

  return (
    <Modal labelledBy="icebreaker-title" onClose={onClose} sheet>
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 id="icebreaker-title" className="font-display text-2xl font-semibold">
            Break the ice! <span aria-hidden>🧊</span>
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-2">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="segmented mt-3 grid-cols-2">
          <SlidingPill />
          {GAMES.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={game === id}
              onClick={() => setGame(id)}
              className="segment font-semibold"
            >
              {name}
            </button>
          ))}
        </div>

        {game === 'wyr' && prompt ? (
          <>
            <div className="mt-4 grid min-h-40 content-center gap-2 text-center" aria-live="polite">
              <p className="violet-fill rounded-2xl px-4 py-3.5 text-lg">{prompt.options[0]}</p>
              <p className="text-sm text-ink-muted">or</p>
              <p className="rounded-2xl bg-cyan px-4 py-3.5 text-lg text-canvas">{prompt.options[1]}</p>
            </div>
            <p className="mt-3 text-sm text-ink-muted">
              You both pick. Answers stay hidden until you both have.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPromptIndex((index) => shuffleIndex(WOULD_YOU_RATHER.length, index))}
                className="btn-secondary"
              >
                <Shuffle aria-hidden className="size-4" />
                Shuffle
              </button>
              <button
                type="button"
                onClick={() =>
                  onSendWyr({
                    type: 'icebreaker_prompt',
                    game: 'wyr',
                    promptId: prompt.id,
                    question: 'Would you rather...',
                    options: [...prompt.options],
                  })
                }
                className="btn-primary"
              >
                Send card
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (lie === null || !ready) return
              onSendTwoTruths(
                {
                  type: 'icebreaker_prompt',
                  game: '2t1l',
                  promptId: TWO_TRUTHS_PRESETS[presetIndex]?.id ?? 'custom',
                  question: 'Two are true. Spot the lie.',
                  options: cleaned,
                },
                lie,
              )
            }}
          >
            <p className="mt-4 text-sm text-ink-muted">
              Write three things about you and mark the one that is a lie.
            </p>
            <div className="mt-3 grid gap-2">
              {statements.map((statement, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={statement}
                    maxLength={ICEBREAKER_LIMITS.statement}
                    aria-label={`Statement ${index + 1}`}
                    placeholder={`Statement ${index + 1}`}
                    onChange={(event) =>
                      setStatements((all) =>
                        all.map((item, i) => (i === index ? event.target.value : item)),
                      )
                    }
                    className="min-h-12 text-box min-w-0 flex-1 rounded-xl px-3.5 text-base placeholder:text-ink-muted"
                  />
                  <button
                    type="button"
                    aria-pressed={lie === index}
                    aria-label={`Statement ${index + 1} is the lie`}
                    onClick={() => setLie(index)}
                    className={`min-h-12 rounded-xl px-4 text-sm font-semibold transition-colors ${
                      lie === index
                        ? 'bg-rose-strong text-white'
                        : 'bg-surface-raised text-ink-muted hover:text-ink'
                    }`}
                  >
                    Lie
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={usePreset} className="btn-secondary">
                <Shuffle aria-hidden className="size-4" />
                Give me ideas
              </button>
              <button type="submit" disabled={!ready} className="btn-primary">
                Send card
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  )
}
