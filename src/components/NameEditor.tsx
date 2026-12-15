import { AtSign, Dices, LoaderCircle, X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import { NAME_CHANGES_PER_WEEK, standing } from '../lib/standing.ts'
import { MAX_ALIAS_LENGTH, randomAlias, type DeviceProfile } from '../lib/storage.ts'
import { toasts } from '../lib/toasts.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { Modal } from './Modal.tsx'

const dateFormat = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })

/** What is typed becomes a valid username, instead of an error about spaces or capitals. */
function toUsername(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s.-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20)
}

export function NameEditor({ profile, onClose }: { profile: DeviceProfile; onClose: () => void }) {
  const { nameChangesLeft: left, nextNameChange } = useStore(standing)
  const [alias, setAlias] = useState(profile.alias)
  const [username, setUsername] = useState(profile.username ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nameId = useId()
  const usernameId = useId()
  const unchanged = alias.trim() === profile.alias && username === profile.username

  useEffect(() => void standing.refresh(), [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (unchanged) {
      onClose()
      return
    }
    setBusy(true)
    setError(null)
    try {
      await appFlow.changeName(alias, username)
      toasts.show('Your new name is saved.')
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    }
  }

  return (
    <Modal labelledBy="name-title" onClose={onClose} sheet>
      <form onSubmit={(event) => void save(event)} className="p-5 text-left pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <h2 id="name-title" className="font-display text-2xl font-semibold">
            Your name
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-2 size-11!">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <BubbleAvatar seed={profile.avatarSeed} headphones cheerful className="mx-auto mt-3 block size-20 short:hidden" />

        <label htmlFor={nameId} className="field-label mt-4">
          Display name
        </label>
        <div className="text-box flex items-center rounded-2xl pr-1 focus-within:outline-2 focus-within:outline-violet">
          <input
            id={nameId}
            value={alias}
            disabled={left === 0}
            maxLength={MAX_ALIAS_LENGTH}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setAlias(event.target.value)}
            className="min-h-12 min-w-0 flex-1 bg-transparent px-4 text-base outline-none disabled:text-ink-muted"
          />
          <button
            type="button"
            aria-label="Suggest a name"
            title="Suggest a name"
            disabled={left === 0}
            onClick={() => setAlias(randomAlias())}
            className="btn-icon size-11! disabled:opacity-40"
          >
            <Dices aria-hidden className="size-5" />
          </button>
        </div>

        <label htmlFor={usernameId} className="field-label mt-4">
          Username
        </label>
        <div className="text-box flex items-center rounded-2xl pl-3.5 focus-within:outline-2 focus-within:outline-violet">
          <AtSign aria-hidden className="size-4.5 shrink-0 text-ink-muted" />
          <input
            id={usernameId}
            value={username}
            disabled={left === 0}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => setUsername(toUsername(event.target.value))}
            className="min-h-12 min-w-0 flex-1 bg-transparent px-2 text-base outline-none disabled:text-ink-muted"
          />
        </div>
        <p className="mt-2 text-sm text-ink-muted">
          Nobody else can have it. Only people you chat with see it, and nobody can search for you. Do not use your
          real name.
        </p>

        <p role="status" className={`card mt-4 px-3.5 py-2.5 text-sm ${left === 0 ? 'text-amber' : ''}`}>
          {left === 0
            ? `You have used both changes. You can change it again on ${
                nextNameChange ? dateFormat.format(new Date(nextNameChange)) : 'another day'
              }.`
            : `You can change it ${NAME_CHANGES_PER_WEEK} times a week. ${left} left.`}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-soft">
            {error}
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="btn-secondary min-h-13!">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || left === 0 || !alias.trim() || username.length < 3}
            className="btn-primary"
          >
            {busy && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}
