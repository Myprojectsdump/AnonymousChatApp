/** Shown instead of the app while .env.local is missing or wrong. */
export function SetupNotice({ problem }: { problem: string }) {
  return (
    <div className="rounded-2xl border border-amber/40 bg-surface px-5 py-4 sm:px-6">
      <p className="flex items-center gap-3 text-sm font-semibold">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-amber" />
        Supabase is not connected yet
      </p>
      <p className="mt-2 text-sm text-ink-muted">{problem}</p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-muted">
        <li>
          Copy the Project URL and publishable key from Supabase into{' '}
          <code className="font-mono text-ink">.env.local</code>.
        </li>
        <li>
          Run <code className="font-mono text-ink">supabase/migration.sql</code> in the SQL Editor.
        </li>
        <li>In Authentication, under Sign In / Providers, turn on “Allow anonymous sign-ins”.</li>
      </ol>
    </div>
  )
}
