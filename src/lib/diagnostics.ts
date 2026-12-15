/** Phase 1 verification checks. Each one exercises the same code the app uses. */
import type { UserUpdate } from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import {
  CryptoSecurityError,
  CryptoVault,
  VAULT_DB_NAME,
  base64ToBytes,
  bytesToBase64,
  createSignedQueueKeyPair,
  decryptMessagePayload,
  deriveChatAesKey,
  encryptMessagePayload,
  generateSafetyFingerprint,
  getKeyFingerprint,
  getOrCreateIdentityKeyPair,
  promotePendingKeyPairToChat,
  utf8,
  verifyPeerEcdhSignature,
  type CryptoSecurityErrorCode,
  type MessageMeta,
  type MessagePayload,
  type SafetyFingerprint,
} from './crypto.ts'
import { BootstrapError, USER_COLUMNS, bootstrapDeviceSession } from './storage.ts'
import { explainSupabaseError, getSupabase } from './supabase.ts'

export type Check = {
  status: 'pass' | 'fail' | 'info'
  label: string
  detail?: string
}

export type DiagnosticReport = {
  checks: Check[]
  facts: { label: string; value: string }[]
  fingerprint?: SafetyFingerprint
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Passes only if `action` throws a CryptoSecurityError with exactly the expected code. */
async function expectRejection(
  label: string,
  code: CryptoSecurityErrorCode,
  action: () => Promise<unknown>,
): Promise<Check> {
  try {
    await action()
    return { status: 'fail', label, detail: 'It was accepted, but it should have been rejected.' }
  } catch (error) {
    if (error instanceof CryptoSecurityError && error.code === code) {
      return { status: 'pass', label, detail: code }
    }
    return { status: 'fail', label, detail: `Unexpected error: ${describeError(error)}` }
  }
}

function expectTrue(label: string, passed: boolean, detail?: string): Check {
  return { status: passed ? 'pass' : 'fail', label, ...(detail ? { detail } : {}) }
}

// -----------------------------------------------------------------------------
// 1. E2EE and anti-MITM
// -----------------------------------------------------------------------------

async function createPeer(label: string, runId: string) {
  const vault = new CryptoVault(`${STORAGE_NAMESPACE}-selftest-${label}-${runId}`)
  const userId = crypto.randomUUID()
  const identity = await getOrCreateIdentityKeyPair(vault)
  const ecdh = await createSignedQueueKeyPair(userId, vault)
  return { vault, userId, identityJwk: identity.publicJwk, ecdh }
}

function textPayload(seq: number, text: string): MessagePayload {
  return { v: 1, seq, type: 'text', text, replyToId: null, ts: Date.now() }
}

function flipFirstBit(base64: string): string {
  const bytes = base64ToBytes(base64)
  bytes[0] = (bytes[0] ?? 0) ^ 1
  return bytesToBase64(bytes)
}

export async function runCryptoSelfTest(): Promise<DiagnosticReport> {
  const runId = crypto.randomUUID()
  const chatId = crypto.randomUUID()
  const [alice, bob, mallory] = await Promise.all([
    createPeer('a', runId),
    createPeer('b', runId),
    createPeer('mitm', runId),
  ])

  try {
    const checks: Check[] = []

    await Promise.all([
      promotePendingKeyPairToChat(chatId, alice.vault),
      promotePendingKeyPairToChat(chatId, bob.vault),
    ])

    const verified = await Promise.all([
      verifyPeerEcdhSignature(bob.identityJwk, bob.ecdh.publicJwk, bob.userId, bob.ecdh.signature),
      verifyPeerEcdhSignature(alice.identityJwk, alice.ecdh.publicJwk, alice.userId, alice.ecdh.signature),
    ])
    checks.push(expectTrue('Both peers verify each other’s signed session key', verified.every(Boolean)))

    checks.push(
      await expectRejection('A swapped public key is rejected', 'SIGNATURE_INVALID', () =>
        verifyPeerEcdhSignature(bob.identityJwk, mallory.ecdh.publicJwk, bob.userId, bob.ecdh.signature),
      ),
      await expectRejection('A key replayed under another user id is rejected', 'SIGNATURE_INVALID', () =>
        verifyPeerEcdhSignature(bob.identityJwk, bob.ecdh.publicJwk, mallory.userId, bob.ecdh.signature),
      ),
    )

    const [aliceKey, bobKey] = await Promise.all([
      deriveChatAesKey(
        chatId, alice.identityJwk, bob.identityJwk, alice.ecdh.publicJwk, bob.ecdh.publicJwk, alice.vault,
      ),
      deriveChatAesKey(
        chatId, bob.identityJwk, alice.identityJwk, bob.ecdh.publicJwk, alice.ecdh.publicJwk, bob.vault,
      ),
    ])

    const aliceMeta: MessageMeta = {
      chatId, senderId: alice.userId, msgId: crypto.randomUUID(), seqNum: 1,
    }
    const bobMeta: MessageMeta = {
      chatId, senderId: bob.userId, msgId: crypto.randomUUID(), seqNum: 1,
    }
    const hello = textPayload(1, 'Hello stranger! 👋 नमस्ते')
    const reply = textPayload(1, 'Hi back 🦊')
    const fromAlice = await encryptMessagePayload(aliceKey, aliceMeta, hello)
    const fromBob = await encryptMessagePayload(bobKey, bobMeta, reply)
    const [readByBob, readByAlice] = await Promise.all([
      decryptMessagePayload(bobKey, aliceMeta, fromAlice),
      decryptMessagePayload(aliceKey, bobMeta, fromBob),
    ])
    checks.push(
      expectTrue(
        'Messages encrypt and decrypt in both directions',
        JSON.stringify(readByBob) === JSON.stringify(hello) &&
          JSON.stringify(readByAlice) === JSON.stringify(reply),
        'AES-256-GCM, with both peers deriving the key independently',
      ),
    )

    const tampered: [string, MessageMeta, typeof fromAlice][] = [
      ['A changed seqNum fails decryption', { ...aliceMeta, seqNum: 2 }, fromAlice],
      ['A changed chatId fails decryption', { ...aliceMeta, chatId: crypto.randomUUID() }, fromAlice],
      ['A changed senderId fails decryption', { ...aliceMeta, senderId: bob.userId }, fromAlice],
      [
        'A single flipped ciphertext bit fails decryption',
        aliceMeta,
        { ...fromAlice, ciphertext: flipFirstBit(fromAlice.ciphertext) },
      ],
    ]
    for (const [label, meta, message] of tampered) {
      checks.push(
        await expectRejection(label, 'DECRYPTION_FAILED', () =>
          decryptMessagePayload(bobKey, meta, message),
        ),
      )
    }

    const [seenByAlice, seenByBob, underAttack] = await Promise.all([
      generateSafetyFingerprint(alice.identityJwk, bob.identityJwk),
      generateSafetyFingerprint(bob.identityJwk, alice.identityJwk),
      generateSafetyFingerprint(alice.identityJwk, mallory.identityJwk),
    ])
    checks.push(
      expectTrue(
        'Both peers see the same Safety Number and emojis',
        seenByAlice.safetyNumber === seenByBob.safetyNumber &&
          seenByAlice.emojis.join() === seenByBob.emojis.join() &&
          seenByAlice.blocks.length === 12,
      ),
      expectTrue(
        'An impostor’s identity key gives a different Safety Number',
        underAttack.safetyNumber !== seenByAlice.safetyNumber,
      ),
    )

    return { checks, facts: [], fingerprint: seenByAlice }
  } finally {
    await Promise.all([alice.vault.destroy(), bob.vault.destroy(), mallory.vault.destroy()])
  }
}

// -----------------------------------------------------------------------------
// 2. IndexedDB persistence
// -----------------------------------------------------------------------------

const LAST_FINGERPRINT_KEY = `${STORAGE_NAMESPACE}:diagnostics-identity`

function comparePreviousFingerprint(fingerprint: string): Check {
  const pageLoad = String(performance.timeOrigin)
  const [savedFingerprint, savedPageLoad] = (localStorage.getItem(LAST_FINGERPRINT_KEY) ?? '').split('|')

  if (savedFingerprint && savedFingerprint !== fingerprint) {
    localStorage.setItem(LAST_FINGERPRINT_KEY, `${fingerprint}|${pageLoad}`)
    return {
      status: 'fail',
      label: 'The identity key changed since the last run',
      detail: 'Expected only if you cleared this site’s IndexedDB.',
    }
  }
  if (savedFingerprint && savedPageLoad !== pageLoad) {
    return { status: 'pass', label: 'The identity key is unchanged after a page reload' }
  }
  localStorage.setItem(LAST_FINGERPRINT_KEY, `${fingerprint}|${pageLoad}`)
  return { status: 'info', label: 'Refresh the page and run this again to confirm the key persists' }
}

export async function runPersistenceTest(): Promise<DiagnosticReport> {
  const identity = await getOrCreateIdentityKeyPair()

  // A second connection proves the key came from disk and not from memory.
  const stored = await new CryptoVault(VAULT_DB_NAME).readIdentity()
  if (!stored) {
    return {
      checks: [{ status: 'fail', label: 'No identity keypair was found in IndexedDB' }],
      facts: [],
    }
  }

  const checks: Check[] = [
    expectTrue(
      'An ECDSA P-256 identity keypair is stored in IndexedDB',
      stored.privateKey.type === 'private' &&
        stored.privateKey.algorithm.name === 'ECDSA' &&
        stored.publicJwk.x === identity.publicJwk.x,
      VAULT_DB_NAME,
    ),
    expectTrue(
      'The private key is marked non-extractable',
      !stored.privateKey.extractable,
      `extractable: ${stored.privateKey.extractable}`,
    ),
  ]

  const exportLabel = 'Exporting the private key is refused by the browser'
  try {
    await crypto.subtle.exportKey('jwk', stored.privateKey)
    checks.push({ status: 'fail', label: exportLabel, detail: 'The private key was exported.' })
  } catch (error) {
    checks.push({
      status: 'pass',
      label: exportLabel,
      detail: error instanceof DOMException ? error.name : describeError(error),
    })
  }

  const algorithm = { name: 'ECDSA', hash: 'SHA-256' }
  const message = utf8('persistence check')
  const signature = await crypto.subtle.sign(algorithm, stored.privateKey, message)
  checks.push(
    expectTrue(
      'The stored key still signs and verifies',
      await crypto.subtle.verify(algorithm, stored.publicKey, signature, message),
    ),
  )

  const fingerprint = await getKeyFingerprint(stored.publicJwk)
  checks.push(comparePreviousFingerprint(fingerprint))

  return {
    checks,
    facts: [
      { label: 'Key fingerprint', value: fingerprint },
      { label: 'Created', value: identity.createdAt.toLocaleString() },
    ],
  }
}

// -----------------------------------------------------------------------------
// 3. Supabase anonymous auth, profile and RLS
// -----------------------------------------------------------------------------

export async function runSupabaseTest(): Promise<DiagnosticReport> {
  const checks: Check[] = []
  const facts: DiagnosticReport['facts'] = []

  let session: Awaited<ReturnType<typeof bootstrapDeviceSession>>
  try {
    session = await bootstrapDeviceSession()
  } catch (error) {
    const signedIn = error instanceof BootstrapError && error.stage === 'profile'
    if (signedIn) checks.push({ status: 'pass', label: 'Signed in anonymously' })
    checks.push({
      status: 'fail',
      label: signedIn ? 'Saving the profile failed' : 'Anonymous sign-in failed',
      detail: explainSupabaseError(
        describeError(error),
        error instanceof BootstrapError ? error.code : null,
      ),
    })
    return { checks, facts }
  }

  checks.push(
    {
      status: 'pass',
      label: 'Signed in anonymously',
      detail: session.isNewUser ? 'New anonymous user created' : 'Existing session resumed',
    },
    { status: 'pass', label: 'Profile saved in public.users' },
  )

  const supabase = getSupabase()
  const readBack = await supabase.from('users').select(USER_COLUMNS).eq('id', session.userId).single()
  if (readBack.error) {
    checks.push({
      status: 'fail',
      label: 'Reading the row back failed',
      detail: explainSupabaseError(readBack.error.message, readBack.error.code || null),
    })
    return { checks, facts }
  }
  checks.push(
    expectTrue(
      'The row reads back under RLS with this device’s identity key',
      readBack.data.identity_pubkey_jwk.x === session.identity.publicJwk.x &&
        readBack.data.identity_pubkey_jwk.y === session.identity.publicJwk.y,
    ),
  )

  // karma_score is missing from UserUpdate on purpose, so the cast imitates a tampering client.
  const forged = { karma_score: 9999 } as UserUpdate
  const forgery = await supabase.from('users').update(forged).eq('id', session.userId)
  checks.push(
    expectTrue(
      'The database refuses a forged karma score',
      forgery.error?.code === '42501',
      forgery.error ? forgery.error.message : 'The update was accepted. Run supabase/migration.sql again.',
    ),
  )

  const trending = await supabase.rpc('get_trending_interests')
  checks.push(
    trending.error
      ? {
          status: 'fail',
          label: 'The matchmaking functions are missing',
          detail: explainSupabaseError(trending.error.message, trending.error.code || null),
        }
      : { status: 'pass', label: 'The matchmaking functions are installed' },
  )

  facts.push(
    { label: 'auth.uid()', value: session.userId },
    { label: 'Alias', value: readBack.data.alias },
    { label: 'Row created', value: new Date(readBack.data.created_at).toLocaleString() },
    { label: 'Last seen', value: new Date(readBack.data.last_seen_at).toLocaleString() },
  )
  return { checks, facts }
}
