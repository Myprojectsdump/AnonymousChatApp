import { Check as CheckIcon, Info, LoaderCircle, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { APP_NAME } from '../lib/brand.ts'
import { isCryptoAvailable } from '../lib/crypto.ts'
import {
  runCryptoSelfTest,
  runPersistenceTest,
  runSupabaseTest,
  type Check,
  type DiagnosticReport,
} from '../lib/diagnostics.ts'
import { loadProfile, setTermsAccepted } from '../lib/storage.ts'
import { supabaseConfig } from '../lib/supabase.ts'
import { SetupNotice } from './SetupNotice.tsx'

type RunState =
  | { phase: 'idle' }
  | { phase: 'running' }
  | { phase: 'done'; report: DiagnosticReport; durationMs: number }

const CHECK_STYLES = {
  pass: { Icon: CheckIcon, className: 'text-emerald', srLabel: 'Passed' },
  fail: { Icon: X, className: 'text-rose', srLabel: 'Failed' },
  info: { Icon: Info, className: 'text-cyan', srLabel: 'Note' },
} as const

function CheckRow({ check }: { check: Check }) {
  const { Icon, className, srLabel } = CHECK_STYLES[check.status]
  return (
    <li className="flex gap-3 py-2">
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${className}`} strokeWidth={2.5} />
      <div className="min-w-0">
        <p className="text-sm">
          <span className="sr-only">{srLabel}: </span>
          {check.label}
        </p>
        {check.detail && (
          <p
            className={`mt-0.5 text-xs break-words ${check.status === 'fail' ? 'text-rose-soft' : 'text-ink-muted'}`}
          >
            {check.detail}
          </p>
        )}
      </div>
    </li>
  )
}

function Report({ report, durationMs }: { report: DiagnosticReport; durationMs: number }) {
  const failed = report.checks.filter((check) => check.status === 'fail').length
  const passed = report.checks.filter((check) => check.status === 'pass').length
  return (
    <div className="border-t border-line px-5 py-4 sm:px-6">
      <p className={`text-sm font-semibold ${failed ? 'text-rose-soft' : 'text-emerald'}`}>
        {failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`}
        <span className="ml-2 font-normal text-ink-muted">{Math.round(durationMs)} ms</span>
      </p>
      <ul className="mt-2 divide-y divide-line">
        {report.checks.map((check) => (
          <CheckRow key={check.label} check={check} />
        ))}
      </ul>

      {report.fingerprint && (
        <div className="mt-4 rounded-xl bg-canvas p-4">
          <h3 className="text-sm font-semibold">Safety Number</h3>
          <p className="mt-2 flex gap-3 text-3xl" aria-label="Emoji fingerprint">
            {report.fingerprint.emojis.map((emoji, index) => (
              <span key={index}>{emoji}</span>
            ))}
          </p>
          <ol className="mt-3 grid max-w-md grid-cols-3 gap-x-4 gap-y-1 font-mono text-base tabular-nums sm:grid-cols-4">
            {report.fingerprint.blocks.map((block, index) => (
              <li key={index}>{block}</li>
            ))}
          </ol>
        </div>
      )}

      {report.facts.length > 0 && (
        <dl className="mt-4 grid gap-3 rounded-xl bg-canvas p-4">
          {report.facts.map((fact) => (
            <div key={fact.label} className="sm:grid sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="text-sm text-ink-muted">{fact.label}</dt>
              <dd className="font-mono text-sm break-words">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

type TestCardProps = {
  title: string
  description: string
  buttonLabel: string
  run: () => Promise<DiagnosticReport>
  disabled?: boolean
  children?: ReactNode
}

function TestCard({ title, description, buttonLabel, run, disabled = false, children }: TestCardProps) {
  const [state, setState] = useState<RunState>({ phase: 'idle' })
  const headingId = useId()
  const running = state.phase === 'running'

  async function handleRun() {
    setState({ phase: 'running' })
    const startedAt = performance.now()
    let report: DiagnosticReport
    try {
      report = await run()
    } catch (error) {
      report = {
        checks: [
          {
            status: 'fail',
            label: 'The test stopped unexpectedly',
            detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          },
        ],
        facts: [],
      }
    }
    setState({ phase: 'done', report, durationMs: performance.now() - startedAt })
  }

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-line bg-surface">
      <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-semibold">
            {title}
          </h2>
          <p className="mt-1 max-w-prose text-sm text-ink-muted">{description}</p>
          {children}
        </div>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={disabled || running}
          className="btn-primary min-h-11! shrink-0 text-sm"
        >
          {running && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
          {running ? 'Running' : buttonLabel}
        </button>
      </div>
      <div aria-live="polite">
        {state.phase === 'done' && <Report report={state.report} durationMs={state.durationMs} />}
      </div>
    </section>
  )
}

function ConnectionStatus() {
  if (supabaseConfig.ok) {
    return (
      <div className="rounded-2xl border border-line bg-surface px-5 py-4 sm:px-6">
        <p className="flex items-center gap-3 text-sm">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-emerald" />
          <span className="min-w-0 break-words">
            <strong className="font-semibold">.env.local is set.</strong>{' '}
            <span className="text-ink-muted">
              {supabaseConfig.host}, using a {supabaseConfig.keyKind} key
            </span>
          </span>
        </p>
      </div>
    )
  }
  return (
    <>
      <SetupNotice problem={supabaseConfig.problem} />
      <p className="text-sm text-ink-muted">The first two tests below work without Supabase.</p>
    </>
  )
}

/** The test harness from Phase 1, available at /?debug=1. */
export function DiagnosticsDashboard() {
  const [termsAccepted, setTerms] = useState(() => loadProfile().termsAccepted)
  const cryptoAvailable = isCryptoAvailable()

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-14">
      <header>
        <p className="flex items-center gap-2.5 font-semibold">
          <img src="/favicon.svg" alt="" className="size-7" />
          {APP_NAME}
        </p>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          Phase 1 verification
        </h1>
        <p className="mt-2 max-w-prose text-ink-muted">
          Check the encryption, key storage and Supabase layers that the chat is built on.
        </p>
      </header>

      <div className="mt-8 grid gap-4">
        <ConnectionStatus />

        {!cryptoAvailable && (
          <p role="alert" className="rounded-2xl border border-rose/50 bg-surface px-5 py-4 text-sm sm:px-6">
            Encryption is unavailable on this address. Open the app over https:// or on http://localhost.
          </p>
        )}

        <TestCard
          title="Encryption and anti-MITM"
          description="Simulates two peers and an attacker on this device, then tries to swap keys and tamper with messages."
          buttonLabel="Run E2EE & Anti-MITM Self-Test"
          run={runCryptoSelfTest}
          disabled={!cryptoAvailable}
        />

        <TestCard
          title="Key storage"
          description="Creates or loads this device’s identity key and confirms that its private half cannot be read."
          buttonLabel="Test IndexedDB Persistence"
          run={runPersistenceTest}
          disabled={!cryptoAvailable}
        />

        <TestCard
          title="Anonymous sign-in and profile"
          description="Signs in without any login, saves this device’s profile and reads it back under row-level security."
          buttonLabel="Test Supabase Auth & Profile"
          run={runSupabaseTest}
          disabled={!cryptoAvailable || !supabaseConfig.ok || !termsAccepted}
        >
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(event) => setTerms(setTermsAccepted(event.target.checked).termsAccepted)}
              className="size-4 shrink-0 accent-violet"
            />
            I am 18 or older and accept the Terms. No account is created until this is ticked.
          </label>
        </TestCard>
      </div>
    </main>
  )
}
