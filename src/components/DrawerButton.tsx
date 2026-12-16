import { UsersRound } from 'lucide-react'
import { useShell } from './shell.ts'

/** Opens the page of friends and history on phones, and shows or hides the sidebar on wide screens. */
export function DrawerButton({ className = '' }: { className?: string }) {
  const { attention, drawerOpen, toggleDrawer } = useShell()
  const label = attention > 0 ? `Friends, ${attention} new` : 'Friends'
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={drawerOpen}
      title="Friends and chats"
      onClick={toggleDrawer}
      className={`btn-icon relative size-11! border border-line-strong bg-surface-raised text-ink! hover:bg-line-strong ${className}`}
    >
      <UsersRound aria-hidden className="size-5" />
      {attention > 0 && !drawerOpen && (
        <span
          aria-hidden
          data-testid="attention"
          className="reveal-in absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-strong px-1 text-xs font-semibold text-white tabular-nums"
        >
          {attention > 99 ? '99+' : attention}
        </span>
      )}
    </button>
  )
}
