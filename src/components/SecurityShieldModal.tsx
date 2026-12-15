import { BadgeCheck, Check, Copy, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import type { SafetyFingerprint } from '../lib/crypto.ts'
import { Modal } from './Modal.tsx'

const CHECKS = [
  'ECDSA P-256 Signature Verified',
  'ECDH + HKDF-SHA256 Transcript Bound',
  'AES-256-GCM + AAD Active',
] as const

export function SecurityShieldModal({
  fingerprint,
  partnerName,
  onClose,
}: {
  fingerprint: SafetyFingerprint
  partnerName: string
  onClose: () => void
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(fingerprint.safetyNumber)
      setCopyState('copied')
      setTimeout(() => setCopyState('idle'), 2_000)
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <Modal labelledBy="shield-title" onClose={onClose}>
      <div className="p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <ShieldCheck aria-hidden className="size-9 shrink-0 text-emerald-soft" />
          <div className="min-w-0 flex-1">
            <h2 id="shield-title" className="font-display text-2xl leading-tight font-semibold">
              This chat is encrypted
            </h2>
            <p className="mt-0.5 text-ink-muted">
              Between you and <bdi className="font-semibold text-ink">{partnerName}</bdi>
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mt-1 -mr-2">
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <p
          data-testid="shield-emojis"
          aria-label="Emoji fingerprint"
          className="mt-5 grid grid-cols-4 rounded-2xl border border-line bg-canvas py-4 text-center text-[2.75rem] leading-none sm:text-5xl"
        >
          {fingerprint.emojis.map((emoji, index) => (
            <span key={index}>{emoji}</span>
          ))}
        </p>
        <p className="mt-3">
          If your stranger sees these exact 4 emojis, nobody—not even the server—can read or intercept
          this chat.
        </p>

        <div className="mt-5 flex items-center justify-between gap-3">
          <h3 className="font-semibold">Safety number</h3>
          <button
            type="button"
            onClick={() => void copy()}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-surface-raised px-3 text-sm font-semibold transition-colors hover:bg-line-strong"
          >
            {copyState === 'copied' ? (
              <Check aria-hidden className="size-4 text-emerald-soft" />
            ) : (
              <Copy aria-hidden className="size-4" />
            )}
            {copyState === 'copied' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <ol
          data-testid="safety-number"
          aria-label="60-digit safety number"
          className="mt-2 grid grid-cols-4 gap-x-2 gap-y-1.5 rounded-2xl border border-line bg-canvas px-3 py-3.5 text-center font-mono text-base tabular-nums select-text sm:text-lg"
        >
          {fingerprint.blocks.map((block, index) => (
            <li key={index}>{block}</li>
          ))}
        </ol>
        {copyState === 'failed' && (
          <p role="alert" className="mt-2 text-sm text-rose-soft">
            The browser blocked copying. Select the digits instead.
          </p>
        )}
        <p className="mt-2 text-sm text-ink-muted">
          Compare outside this chat, such as on a call. All 60 digits are the strongest check.
        </p>

        <ul className="mt-5 flex flex-wrap gap-2">
          {CHECKS.map((check) => (
            <li
              key={check}
              className="flex items-center gap-1.5 rounded-full bg-emerald/12 py-1.5 pr-3 pl-2 text-sm font-semibold text-emerald-soft"
            >
              <BadgeCheck aria-hidden className="size-4 shrink-0" />
              {check}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
