import { Languages } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  SameLanguageError,
  giveOnlineConsent,
  hasOnlineConsent,
  targetLanguageName,
  translateOnDevice,
  translateOnline,
} from '../lib/translate.ts'

type State =
  | { phase: 'idle' | 'working' | 'asking' | 'same' }
  | { phase: 'done'; text: string; showOriginal: boolean }
  | { phase: 'failed'; message: string }

const linkButton = 'tap min-h-6 font-semibold underline-offset-2 hover:underline'

/** An incoming text message that can be translated in place, only when asked to. */
export function TranslatableText({ text, children }: { text: string; children: ReactNode }) {
  const [state, setState] = useState<State>({ phase: 'idle' })

  const hasWords = /\p{L}/u.test(text) // Nothing to translate in a lone emoji or number.

  async function run(work: () => Promise<string | null>) {
    setState({ phase: 'working' })
    try {
      const translated = await work()
      setState(
        translated === null
          ? { phase: 'asking' }
          : { phase: 'done', text: translated, showOriginal: false },
      )
    } catch (error) {
      setState(
        error instanceof SameLanguageError
          ? { phase: 'same' }
          : { phase: 'failed', message: error instanceof Error ? error.message : String(error) },
      )
    }
  }

  const translate = () =>
    run(async () => {
      const local = await translateOnDevice(text)
      if (local !== null) return local
      return hasOnlineConsent() ? translateOnline(text) : null
    })

  const agree = () => {
    giveOnlineConsent()
    return run(() => translateOnline(text))
  }

  return (
    <>
      <p dir="auto" className="wrap-anywhere whitespace-pre-wrap">
        {state.phase === 'done' && !state.showOriginal ? state.text : text}
        {/* Only the last line of the bubble shares its corner with the time. */}
        {state.phase === 'idle' && children}
      </p>
      {state.phase === 'idle' && hasWords && (
        // Beside the bubble, so that it costs the message no height.
        <button
          type="button"
          aria-label="Translate"
          title="Translate"
          onClick={() => void translate()}
          className="tap absolute bottom-0 left-full grid size-8 place-items-center rounded-full text-ink-muted/70 transition-colors hover:text-cyan"
        >
          <Languages aria-hidden className="size-4" />
        </button>
      )}
      <div className={state.phase === 'idle' ? 'sr-only' : 'mt-1 flex items-end justify-between gap-4 text-xs text-ink-muted'}>
        <div aria-live="polite">
          {state.phase === 'working' && 'Translating'}
          {state.phase === 'same' && `Already in ${targetLanguageName()}`}
          {state.phase === 'asking' && (
          <div className="mt-1.5 max-w-64 border-t border-line-strong pt-2 text-sm">
            <p>
              Your browser cannot translate this itself. MyMemory, an outside service, would see this
              message unencrypted.
            </p>
            <p className="mt-1 flex gap-4 text-ink">
              <button type="button" onClick={() => void agree()} className={linkButton}>
                Use MyMemory
              </button>
              <button type="button" onClick={() => setState({ phase: 'idle' })} className={linkButton}>
                Keep private
              </button>
            </p>
          </div>
        )}
          {state.phase === 'failed' && (
          <span className="text-rose-soft">
            {state.message}{' '}
            <button type="button" onClick={() => void translate()} className={linkButton}>
              Try again
            </button>
          </span>
        )}
          {state.phase === 'done' && (
          <button
            type="button"
            onClick={() => setState({ ...state, showOriginal: !state.showOriginal })}
            className={linkButton}
          >
            {state.showOriginal ? 'Show translation' : 'Show original'}
          </button>
        )}
        </div>
        {state.phase !== 'idle' && children}
      </div>
    </>
  )
}
