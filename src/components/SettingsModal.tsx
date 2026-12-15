import { Check, Copy, Dices, Download, LoaderCircle, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { PRIVACY, TERMS } from '../content/legal.ts'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import { APP_NAME } from '../lib/brand.ts'
import { installPrompt, needsManualInstall } from '../lib/install.ts'
import { alerts, type AlertStatus } from '../lib/alerts.ts'
import { playCue, preferences, vibrate } from '../lib/preferences.ts'
import { INTEREST_AUDIENCES, type DeviceProfile } from '../lib/storage.ts'
import type { InterestAudience } from '../types/database.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'
import { LegalText } from './LegalText.tsx'
import { Modal } from './Modal.tsx'
import { NameEditor } from './NameEditor.tsx'
import { SlidingPill } from './SlidingPill.tsx'

type Tab = 'settings' | 'terms' | 'privacy'

const TABS: { id: Tab; label: string }[] = [
  { id: 'settings', label: 'Settings' },
  { id: 'terms', label: 'Terms' },
  { id: 'privacy', label: 'Privacy' },
]

const AUDIENCES: Record<InterestAudience, { label: string; hint: string }> = {
  everyone: {
    label: 'Everyone',
    hint: 'Everyone you chat with can see your interests, and you see the interests of everyone who chose the same.',
  },
  friends: {
    label: 'Friends',
    hint: 'Only people who became your friend can see your interests, and you can see theirs.',
  },
  nobody: {
    label: 'No one',
    hint: 'No one can see your interests, and you cannot see anyone else’s. They still help to find a match.',
  },
}

function InterestPrivacy({ audience }: { audience: InterestAudience }) {
  return (
    <fieldset>
      <legend className="field-label">Who can see your interests</legend>
      <div className="segmented grid-cols-3">
        <SlidingPill />
        {INTEREST_AUDIENCES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={audience === id}
            onClick={() => appFlow.changeProfile({ interestsVisibleTo: id })}
            className="segment font-semibold"
          >
            {AUDIENCES[id].label}
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 min-h-10 text-sm text-ink-muted">
        {AUDIENCES[audience].hint}
      </p>
    </fieldset>
  )
}

function ProfileEditor({ profile }: { profile: DeviceProfile }) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        aria-label="Give me a new face"
        title="New face"
        onClick={() => appFlow.changeProfile({ avatarSeed: crypto.randomUUID() })}
        className="group relative shrink-0 rounded-2xl"
      >
        <BubbleAvatar seed={profile.avatarSeed} headphones cheerful className="m-1.5 size-18" />
        <span className="absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full bg-surface-raised text-ink-muted group-hover:text-cyan">
          <Dices aria-hidden className="size-4" />
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xl font-semibold">
          <bdi>{profile.alias}</bdi>
        </p>
        {profile.username && <p className="truncate text-sm text-ink-muted">@{profile.username}</p>}
        <button type="button" onClick={() => setEditing(true)} className="btn-secondary mt-2 min-h-11! text-sm">
          <Pencil aria-hidden className="size-4" />
          Change name
        </button>
      </div>
      {editing && <NameEditor profile={profile} onClose={() => setEditing(false)} />}
    </div>
  )
}

function Toggle({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-14 items-center gap-4 py-2">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-ink-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="h-7 w-12 shrink-0 rounded-full bg-line-strong p-1 transition-colors peer-checked:bg-violet-strong peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan peer-checked:[&>span]:translate-x-5"
      >
        <span className="block size-5 rounded-full bg-white transition-transform duration-500 ease-(--spring)" />
      </span>
    </label>
  )
}

const ALERT_HINTS: Record<AlertStatus, string> = {
  off: 'With sound, even when this app is closed. They say who wrote, never what.',
  working: 'Waiting for your browser',
  on: 'With sound, even when this app is closed. They say who wrote, never what.',
  blocked: 'Blocked in your browser. Allow notifications for this site in its settings, then reload.',
  'needs-install': 'On iPhone and iPad, add this app to your Home Screen first. You find that in the Share menu.',
  unsupported: 'This browser cannot show them.',
}

function AlertSetting() {
  const { status, problem } = useStore(alerts)
  const usable = status === 'on' || status === 'off'
  return (
    <Toggle
      label="Message alerts"
      hint={problem ?? ALERT_HINTS[status]}
      checked={status === 'on' || status === 'working'}
      disabled={!usable}
      onChange={(next) => void (next ? alerts.turnOn() : alerts.turnOff())}
    />
  )
}

function AnonymousId({ userId }: { userId: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <p className="font-semibold">Anonymous ID</p>
      <div className="mt-1 text-box flex items-center gap-1 rounded-xl pl-3.5">
        <code className="min-w-0 flex-1 truncate font-mono text-sm text-ink-muted select-all">{userId}</code>
        <button
          type="button"
          aria-label="Copy anonymous ID"
          onClick={() => {
            navigator.clipboard.writeText(userId).then(
              () => setCopied(true),
              () => setCopied(false), // The ID can still be selected by hand.
            )
          }}
          className="btn-icon size-11!"
        >
          {copied ? (
            <Check aria-hidden className="size-4 text-emerald-soft" />
          ) : (
            <Copy aria-hidden className="size-4" />
          )}
        </button>
      </div>
      <p className="mt-1.5 text-sm text-ink-muted">
        Include it if you ask us to delete your data from the server.
      </p>
    </div>
  )
}

function InstallSection() {
  const { available } = useStore(installPrompt)
  if (available) {
    return (
      <button type="button" onClick={() => void installPrompt.install()} className="btn-secondary w-full">
        <Download aria-hidden className="size-5" />
        Install {APP_NAME}
      </button>
    )
  }
  if (!needsManualInstall()) return null
  return (
    <p className="text-sm text-ink-muted">
      To install {APP_NAME}, open the Share menu and choose Add to Home Screen. The installed app has its own
      keys and chats, separate from this browser.
    </p>
  )
}

function ResetSection() {
  const [step, setStep] = useState<'idle' | 'first' | 'second' | 'erasing'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function reset() {
    setStep('erasing')
    setError(null)
    try {
      await appFlow.resetDevice()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setStep('idle')
    }
  }

  if (step === 'erasing') {
    return (
      <p role="status" className="flex min-h-12 items-center justify-center gap-2 text-ink-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        Erasing this device
      </p>
    )
  }
  if (step === 'idle') {
    return (
      <>
        <button type="button" onClick={() => setStep('first')} className="btn-secondary w-full text-rose-soft">
          <Trash2 aria-hidden className="size-5" />
          Reset my device data
        </button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-rose-soft">
            {error}
          </p>
        )}
      </>
    )
  }
  const first = step === 'first'
  return (
    <div
      ref={(box) => box?.scrollIntoView({ block: 'nearest' })}
      role="group"
      aria-label="Confirm the reset"
      className="scroll-mb-5 rounded-2xl bg-rose-strong/15 p-4"
    >
      <p className="font-semibold">{first ? 'Erase everything on this device?' : 'Are you completely sure?'}</p>
      <p className="mt-1 text-sm text-ink-muted">
        {first
          ? 'This ends your active chat and deletes your keys, messages, friends list and settings from this browser. You start again as someone new.'
          : 'Your chats and friends cannot be brought back by anyone. Encrypted copies of your messages stay on the server, but nobody can read them.'}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setStep('idle')} className="btn-secondary">
          Keep my data
        </button>
        <button
          key={step}
          type="button"
          onClick={() => (first ? setStep('second') : void reset())}
          className="btn-secondary bg-rose-strong! text-white"
        >
          {first ? 'Continue' : 'Erase now'}
        </button>
      </div>
    </div>
  )
}

export function SettingsModal({
  profile,
  userId,
  onClose,
}: {
  profile: DeviceProfile
  userId: string
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>('settings')
  const { haptics, sounds } = useStore(preferences)

  return (
    <Modal labelledBy="settings-title" onClose={onClose} sheet>
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 z-10 -mx-5 -mt-5 bg-surface px-5 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <h2 id="settings-title" className="font-display text-2xl font-semibold">
              {tab === 'settings' ? 'Settings' : tab === 'terms' ? TERMS.title : PRIVACY.title}
            </h2>
            <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-2 size-11!">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <div className="segmented mt-2 grid-cols-3">
            <SlidingPill />
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={(event) => {
                  setTab(id)
                  event.currentTarget.closest('dialog')?.scrollTo({ top: 0 })
                }}
                className="segment font-semibold"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'settings' && (
          <div className="mt-3 space-y-5">
            <ProfileEditor profile={profile} />
            <InterestPrivacy audience={profile.interestsVisibleTo} />
            <div className="card divide-y divide-line px-4">
              <AlertSetting />
              <Toggle
                label="Haptic vibration"
                hint="For swipes and long presses, on phones that support it"
                checked={haptics}
                onChange={(next) => {
                  preferences.set({ haptics: next })
                  vibrate(18)
                }}
              />
              <Toggle
                label="Sounds"
                hint="For messages, matches and friend requests while the app is open"
                checked={sounds}
                onChange={(next) => {
                  preferences.set({ sounds: next })
                  playCue('message')
                }}
              />
            </div>
            <AnonymousId userId={userId} />
            <InstallSection />
            <ResetSection />
          </div>
        )}
        {tab !== 'settings' && (
          <div key={tab} className="mt-3">
            <LegalText document={tab === 'terms' ? TERMS : PRIVACY} />
          </div>
        )}
      </div>
    </Modal>
  )
}
