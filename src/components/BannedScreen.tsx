import { CONTACT } from '../content/legal.ts'
import type { Standing } from '../lib/standing.ts'
import { HillScene } from './art/Scenery.tsx'
import { ShieldPal } from './art/Pals.tsx'

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeStyle: 'short' })

/** Nothing else is available while a ban lasts. The database refuses it as well. */
export function BannedScreen({ standing: { bannedUntil, banReason }, userId }: { standing: Standing; userId: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
      <HillScene className="fixed inset-x-0 bottom-0 -z-10 h-64 w-full" />
      <ShieldPal upset className="size-28" />
      <h1 className="mt-4 font-display text-3xl font-semibold">You are banned</h1>
      <p role="alert" className="mt-2 text-balance">
        {banReason ? `Reason: ${banReason.charAt(0).toLowerCase()}${banReason.slice(1)}. ` : ''}
        {bannedUntil
          ? `You can come back on ${dateFormat.format(new Date(bannedUntil))}.`
          : 'This ban does not end.'}
      </p>
      <p className="mt-4 text-sm text-balance text-ink-muted">
        Links, scams, threats and harassment keep people from feeling safe here. If you think this is a mistake, write
        to {CONTACT} and include this ID.
      </p>
      <code className="text-box mt-3 max-w-full rounded-xl px-3 py-2 font-mono text-sm break-all text-ink-muted select-all">
        {userId}
      </code>
    </main>
  )
}
