import { LoaderCircle, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  finishHumanCheck,
  solvePuzzle,
  startHumanCheck,
  type HumanPuzzle,
  type Mood,
} from '../lib/standing.ts'
import { At, Character, type CharacterLook } from './art/Character.tsx'
import { ShieldPal } from './art/Pals.tsx'
import { Modal } from './Modal.tsx'

const LOOKS: Record<Mood, Omit<CharacterLook, 'color'>> = {
  sleepy: { eyes: 'closed', mouth: 'none' },
  happy: { eyes: 'happy', mouth: 'grin', blush: true },
  surprised: { eyes: 'wide', mouth: 'oh' },
  sad: { eyes: 'dots', mouth: 'frown' },
  cool: { eyes: 'shades', mouth: 'smile' },
  loving: { eyes: 'hearts', mouth: 'smile', blush: true },
}

const QUESTIONS: Record<Mood, string> = {
  sleepy: 'Tap everyone who is asleep',
  happy: 'Tap everyone who is laughing',
  surprised: 'Tap everyone who is surprised',
  sad: 'Tap everyone who is sad',
  cool: 'Tap everyone in sunglasses',
  loving: 'Tap everyone who is in love',
}

const NAMES: Record<Mood, string> = {
  sleepy: 'asleep',
  happy: 'laughing',
  surprised: 'surprised',
  sad: 'sad',
  cool: 'in sunglasses',
  loving: 'in love',
}

const COLORS = ['#9b7bff', '#4cd7f0', '#34d399', '#ffc94d', '#ff8fab', '#fb923c', '#60a5fa']

function Face({ mood, index }: { mood: Mood; index: number }) {
  return (
    <svg viewBox="-2 -2 68 68" aria-hidden className="art size-full">
      <Character {...LOOKS[mood]} color={COLORS[(index * 3) % COLORS.length] ?? '#9b7bff'}>
        {mood === 'sleepy' && (
          <At x={54} y={10} className="a-rise">
            <path
              d="M-4-4h8l-8 8h8"
              fill="none"
              stroke="#e0d6ff"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </At>
        )}
        {mood === 'sad' && (
          <At x={22} y={34} className="a-fall">
            <path d="M0-4C2.6-.6 3.4 1 3.4 2.4a3.4 3.4 0 0 1-6.8 0C-3.4 1-2.6-.6 0-4z" fill="#e0f7ff" />
          </At>
        )}
      </Character>
    </svg>
  )
}

/** Once per account, before the first chat. The answer is checked by the database. */
export function HumanCheck({ onPassed, onClose }: { onPassed: () => void; onClose: () => void }) {
  const [puzzle, setPuzzle] = useState<HumanPuzzle | null>(null)
  const [picks, setPicks] = useState<readonly number[]>([])
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const work = useRef<{ solution: Promise<string>; stop: AbortController } | null>(null)

  const load = useCallback(async () => {
    work.current?.stop.abort()
    setPuzzle(null)
    setPicks([])
    try {
      const next = await startHumanCheck()
      const stop = new AbortController()
      const solution = solvePuzzle(next, stop.signal)
      solution.catch(() => undefined) // Stopped on purpose, when the dialog closes.
      work.current = { solution, stop }
      setPuzzle(next)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause))
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(() => void load())
    return () => {
      clearTimeout(first)
      work.current?.stop.abort()
    }
  }, [load])

  async function check() {
    if (!work.current) return
    setChecking(true)
    setMessage(null)
    try {
      if (await finishHumanCheck(picks, await work.current.solution)) {
        onPassed()
        return
      }
      setMessage('Not quite. Here is a new one.')
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause))
    }
    setChecking(false)
    await load()
  }

  return (
    <Modal labelledBy="human-title" onClose={onClose}>
      <div className="p-5 text-center sm:p-6">
        <div className="relative">
          <ShieldPal className="mx-auto size-20 short:size-14 low:hidden" />
          <button type="button" aria-label="Close" onClick={onClose} className="btn-icon absolute -top-2 -right-2 size-11!">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <h2 id="human-title" className="mt-1 font-display text-2xl font-semibold">
          Quick human check
        </h2>
        <p className="mt-1 text-sm text-balance text-ink-muted">
          Only once, before your first chat. It keeps bots and fake accounts out.
        </p>

        {puzzle ? (
          <fieldset disabled={checking} className="mt-4">
            <legend className="mx-auto font-display text-lg font-semibold">{QUESTIONS[puzzle.target]}</legend>
            <div className="mx-auto mt-3 grid max-w-76 grid-cols-3 gap-2 short:max-w-60 low:max-w-none low:grid-cols-6">
              {puzzle.tiles.map((mood, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Face ${index + 1}, ${NAMES[mood]}`}
                  aria-pressed={picks.includes(index)}
                  onClick={() =>
                    setPicks((all) => (all.includes(index) ? all.filter((item) => item !== index) : [...all, index]))
                  }
                  className="card aspect-square p-3 transition-colors hover:bg-line-strong aria-pressed:border-violet aria-pressed:bg-violet-deep aria-pressed:ring-2 aria-pressed:ring-violet"
                >
                  <Face mood={mood} index={index} />
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          !message && (
            <p role="status" className="grid h-80 place-content-center text-ink-muted">
              <LoaderCircle aria-hidden className="mx-auto size-7 animate-spin" />
              <span className="sr-only">Loading the puzzle</span>
            </p>
          )
        )}

        {message && (
          <p role="alert" className="mt-3 text-sm text-amber">
            {message}
          </p>
        )}
        <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
          <button
            type="button"
            aria-label="Show me different faces"
            title="Different faces"
            disabled={checking}
            onClick={() => {
              setMessage(null)
              void load()
            }}
            className="btn-secondary min-h-13!"
          >
            <RefreshCw aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            disabled={checking || !puzzle || picks.length === 0}
            onClick={() => void check()}
            className="btn-primary"
          >
            {checking && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            {checking ? 'Checking' : 'I am human'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
