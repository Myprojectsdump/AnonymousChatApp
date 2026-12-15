import {
  ArrowLeft,
  ArrowRight,
  Ban,
  ChevronRight,
  FileText,
  Infinity as InfinityIcon,
  LoaderCircle,
  Lock,
  MessageCircleHeart,
  Server,
  ShieldCheck,
  Smartphone,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { PRIVACY, TERMS } from '../content/legal.ts'
import { APP_NAME } from '../lib/brand.ts'
import { RooftopScene, WelcomeScene } from './art/Scenery.tsx'
import { LegalText } from './LegalText.tsx'
import { SlidingPill } from './SlidingPill.tsx'

const POINTS = [
  {
    Icon: MessageCircleHeart,
    tone: 'text-violet-soft',
    title: 'Text and emoji only',
    body: 'Say what you like, in words. Nobody can send photos, videos or files.',
  },
  {
    Icon: Lock,
    tone: 'text-amber',
    title: 'Encrypted end to end',
    body: 'Only you and your chat partner can read your messages.',
  },
  {
    Icon: Smartphone,
    tone: 'text-cyan',
    title: 'Kept on this device',
    body: 'Your messages are stored in this browser. You can erase them anytime.',
  },
  {
    Icon: InfinityIcon,
    tone: 'text-violet-soft',
    title: 'A chat lasts until someone skips',
    body: 'Close the app and come back days later. Your chat is still there.',
  },
] as const

type View = 'welcome' | 'summary' | 'terms' | 'privacy'

type SummaryCard = {
  Icon: LucideIcon
  title: string
  body: string
  view: 'terms' | 'privacy'
  heading: string | null
}

/** The parts people ask about most. Each one opens the full text at that place. */
const SUMMARY: readonly SummaryCard[] = [
  {
    Icon: Server,
    title: 'What our server sees',
    body: 'Your nickname, filters and interests, and who chatted when. Never what was said.',
    view: 'privacy',
    heading: 'What our server stores',
  },
  {
    Icon: Smartphone,
    title: 'What stays on your device',
    body: 'Your keys and readable messages. Anyone who can unlock this device can read them.',
    view: 'privacy',
    heading: 'What stays on your device',
  },
  {
    Icon: Ban,
    title: 'What is not allowed',
    body: 'See what gets a person removed.',
    view: 'terms',
    heading: 'What is not allowed',
  },
  {
    Icon: ShieldCheck,
    title: 'No warranty',
    body: 'The service is provided as it is, without promises.',
    view: 'terms',
    heading: 'No warranty',
  },
  {
    Icon: FileText,
    title: PRIVACY.title,
    body: `Last updated ${PRIVACY.updated}`,
    view: 'privacy',
    heading: null,
  },
]

const TABS: { id: Exclude<View, 'welcome'>; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'terms', label: 'Full Terms' },
  { id: 'privacy', label: 'Privacy' },
]

type TermsGateModalProps = {
  busy: boolean
  error: string | null
  onAccept: () => void
}

export function TermsGateModal({ busy, error, onAccept }: TermsGateModalProps) {
  const [confirmed, setConfirmed] = useState(false)
  const [reminded, setReminded] = useState(false)
  const [view, setView] = useState<View>('welcome')
  const [heading, setHeading] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const reminderId = useId()
  const reminding = reminded && !confirmed

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function show(next: View, at: string | null = null) {
    setView(next)
    setHeading(at)
    scrollerRef.current?.scrollTo({ top: 0 })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (confirmed) onAccept()
    else setReminded(true)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="terms-title"
      // The gate has to be answered, so Escape must not dismiss it. Browsers let a page
      // block only the first Escape, so reopen the dialog if a second one closes it.
      onCancel={(event) => {
        event.preventDefault()
        if (view !== 'welcome') show('welcome')
      }}
      onClose={(event) => event.currentTarget.showModal()}
      className="m-auto h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface text-ink backdrop:bg-transparent sm:h-fit sm:max-h-[calc(100dvh-2rem)] sm:w-[34rem] low:w-[42rem] sm:rounded-4xl sm:border sm:border-violet/35 sm:shadow-2xl sm:shadow-black/60"
    >
      <form onSubmit={handleSubmit} className="flex h-full flex-col sm:max-h-[calc(100dvh-2rem)]">
        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {view === 'welcome' ? (
            <>
              <WelcomeScene className="h-[clamp(6.5rem,20dvh,12.5rem)] w-full low:hidden" />
              <div className="relative -mt-2 px-5 pb-3 low:mt-0 low:pt-4">
                <h1
                  id="terms-title"
                  className="text-center font-display text-3xl leading-[1.12] font-bold text-balance"
                >
                  Before you meet a <span className="text-violet-text">stranger</span>
                </h1>
                <p className="mt-1.5 text-center text-sm text-balance text-ink-muted">
                  {APP_NAME} is for adults (18+). There is nothing to sign up for.
                </p>
                <ul className="mt-4 grid gap-2 low:grid-cols-2">
                  {POINTS.map(({ Icon, tone, title, body }) => (
                    <li key={title} className="card flex items-center gap-3.5 px-3.5 py-2.5">
                      <Icon aria-hidden className={`size-7 shrink-0 ${tone}`} />
                      <div>
                        <p className="text-sm font-semibold">{title}</p>
                        <p className="text-[0.8125rem] leading-snug text-ink-muted">{body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      ['terms', TERMS.title],
                      ['privacy', PRIVACY.title],
                    ] as const
                  ).map(([id, title]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => show(id)}
                      className="card flex min-h-11 items-center justify-between gap-1 pr-2 pl-3.5 text-left text-[0.8125rem] font-semibold transition-colors hover:bg-line-strong"
                    >
                      {title}
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-muted" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="flex min-h-full flex-col">
              <div className="sticky top-0 z-10 bg-surface px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
                <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
                  <button
                    type="button"
                    aria-label="Back"
                    onClick={() => show('welcome')}
                    className="btn-icon size-11!"
                  >
                    <ArrowLeft aria-hidden className="size-5" />
                  </button>
                  <h1 id="terms-title" className="text-center font-display text-xl font-semibold">
                    Terms and privacy
                  </h1>
                </div>
                <div className="segmented mt-2 grid-cols-3">
                  <SlidingPill />
                  {TABS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={view === id}
                      onClick={() => show(id)}
                      className="segment"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {view === 'summary' ? (
                <>
                  <ul className="grid gap-2.5 px-5 pt-1">
                    {SUMMARY.map(({ Icon, title, body, view: target, heading: at }) => (
                      <li key={title}>
                        <button
                          type="button"
                          onClick={() => show(target, at)}
                          className="card flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors hover:bg-line-strong"
                        >
                          <Icon aria-hidden className="size-7 shrink-0 text-violet-soft" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold">{title}</span>
                            <span className="block text-sm text-ink-muted">{body}</span>
                          </span>
                          <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <RooftopScene className="mt-4 min-h-28 w-full flex-1 sm:h-32 sm:flex-none" />
                </>
              ) : (
                <div key={`${view}:${heading}`} className="px-5 pb-6">
                  <LegalText document={view === 'terms' ? TERMS : PRIVACY} focus={heading} />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Always in view, however long the text above is. */}
        <div className="border-t border-line bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <label
            className={`flex min-h-11 items-center gap-3 rounded-xl text-sm leading-snug ${
              reminding ? 'nudge text-amber' : ''
            }`}
          >
            <input
              type="checkbox"
              checked={confirmed}
              aria-describedby={reminding ? reminderId : undefined}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="size-6 shrink-0 accent-violet"
            />
            I am 18 or older, and I accept the Terms of Service and the Privacy Policy.
          </label>
          {reminding && (
            <p id={reminderId} role="alert" className="mt-1 text-sm text-amber">
              Please tick the box first.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-rose-soft">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary mt-2.5 w-full">
            {busy && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            {busy ? 'Setting up this device' : error ? 'Try again' : 'Agree and continue'}
            {!busy && !error && <ArrowRight aria-hidden className="size-5" />}
          </button>
        </div>
      </form>
    </dialog>
  )
}
