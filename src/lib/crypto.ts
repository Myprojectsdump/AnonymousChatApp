/**
 * Amaze Chat end-to-end encryption.
 *
 *   identity   ECDSA P-256, long-term, non-extractable, one per device
 *   session    ECDH P-256, one per chat, non-extractable, signed by the identity key
 *   message    AES-256-GCM, key from HKDF-SHA256 bound to the chat id and all four public keys
 *
 * Private keys are generated with extractable = false and live only as opaque CryptoKey
 * objects in IndexedDB. JavaScript, including injected JavaScript, can use them on this
 * device but can never read the key bytes.
 *
 * What this does and does not defend against: signatures stop anyone from swapping a
 * session key without also swapping the identity key. A malicious server could swap both,
 * and the only defence against that is people comparing the Safety Number out of band.
 */
import type { P256PublicJwk } from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import { FINGERPRINT_EMOJIS } from './fingerprintEmojis.ts'

type Bytes = Uint8Array<ArrayBuffer>

const ECDSA_KEY = { name: 'ECDSA', namedCurve: 'P-256' } as const
const ECDSA_SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const
const ECDH_KEY = { name: 'ECDH', namedCurve: 'P-256' } as const

const IV_BYTES = 12
const RAW_POINT_BYTES = 65
const SIGNATURE_BYTES = 64

// -----------------------------------------------------------------------------
// Errors
// -----------------------------------------------------------------------------

export type CryptoSecurityErrorCode =
  | 'INVALID_PUBLIC_KEY'
  | 'SIGNATURE_INVALID'
  | 'KEY_REFLECTION'
  | 'LOCAL_KEY_MISMATCH'
  | 'DECRYPTION_FAILED'
  | 'MALFORMED_PAYLOAD'
  | 'UNSUPPORTED_PAYLOAD'

/** Something does not match what it should: treat as possible tampering, never ignore. */
export class CryptoSecurityError extends Error {
  override readonly name = 'CryptoSecurityError'
  readonly code: CryptoSecurityErrorCode
  constructor(code: CryptoSecurityErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.code = code
  }
}

/** A key this device needs is not in its vault (cleared storage, or another device). */
export class MissingKeyError extends Error {
  override readonly name = 'MissingKeyError'
}

/** Web Crypto exists only in secure contexts: https://, or http://localhost. */
export class CryptoUnavailableError extends Error {
  override readonly name = 'CryptoUnavailableError'
}

export function isCryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && crypto.subtle !== undefined && typeof indexedDB !== 'undefined'
}

function subtle(): SubtleCrypto {
  if (!isCryptoAvailable()) {
    throw new CryptoUnavailableError(
      'Encryption is unavailable here. Open the app over https:// or on http://localhost.',
    )
  }
  return crypto.subtle
}

// -----------------------------------------------------------------------------
// Byte helpers
// -----------------------------------------------------------------------------

const textEncoder = new TextEncoder()

export function utf8(value: string): Bytes {
  return textEncoder.encode(value) as Bytes
}

export function concatBytes(...parts: readonly Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** Bytewise lexicographic order, so both peers sort a pair of keys identically. */
export function compareBytes(a: Bytes, b: Bytes): number {
  const shared = Math.min(a.length, b.length)
  for (let i = 0; i < shared; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0)
    if (difference !== 0) return difference
  }
  return a.length - b.length
}

function concatSorted(a: Bytes, b: Bytes): Bytes {
  return compareBytes(a, b) <= 0 ? concatBytes(a, b) : concatBytes(b, a)
}

export function bytesToBase64(bytes: Bytes): string {
  let binary = ''
  const chunk = 0x8000 // stay below engine argument-count limits
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** Throws a DOMException when the input is not valid base64. */
export function base64ToBytes(base64: string): Bytes {
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

// -----------------------------------------------------------------------------
// Public keys
// -----------------------------------------------------------------------------

/** Keeps only the four public members, so stray or private fields never travel. */
function toCanonicalJwk(jwk: JsonWebKey | P256PublicJwk): P256PublicJwk {
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y || ('d' in jwk && jwk.d)) {
    throw new CryptoSecurityError('INVALID_PUBLIC_KEY', 'Expected a P-256 public key.')
  }
  return { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }
}

async function importPublicKey(jwk: P256PublicJwk, use: 'ECDSA' | 'ECDH'): Promise<CryptoKey> {
  const canonical = toCanonicalJwk(jwk)
  try {
    // The import also checks that the point is really on the curve.
    return use === 'ECDSA'
      ? await subtle().importKey('jwk', canonical, ECDSA_KEY, true, ['verify'])
      : await subtle().importKey('jwk', canonical, ECDH_KEY, true, [])
  } catch (cause) {
    if (cause instanceof CryptoUnavailableError) throw cause
    throw new CryptoSecurityError('INVALID_PUBLIC_KEY', 'The public key is not a valid P-256 point.', {
      cause,
    })
  }
}

/** Canonical 65-byte uncompressed point (0x04 || X || Y) of an already imported key. */
async function exportRawPoint(key: CryptoKey): Promise<Bytes> {
  const raw = new Uint8Array(await subtle().exportKey('raw', key))
  if (raw.length !== RAW_POINT_BYTES) {
    throw new CryptoSecurityError('INVALID_PUBLIC_KEY', 'Unexpected public key encoding.')
  }
  return raw
}

async function publicJwkToRaw(jwk: P256PublicJwk, use: 'ECDSA' | 'ECDH'): Promise<Bytes> {
  return exportRawPoint(await importPublicKey(jwk, use))
}

async function exportPublicJwk(key: CryptoKey): Promise<P256PublicJwk> {
  return toCanonicalJwk(await subtle().exportKey('jwk', key))
}

// -----------------------------------------------------------------------------
// IndexedDB vault
// -----------------------------------------------------------------------------

const VAULT_VERSION = 1
const IDENTITY_STORE = 'identity'
const SESSIONS_STORE = 'sessions'
const IDENTITY_ID = 'device'
export const PENDING_QUEUE_ID = 'pending_queue'
export const VAULT_DB_NAME = `${STORAGE_NAMESPACE}-crypto-vault`

type IdentityRecord = {
  id: typeof IDENTITY_ID
  privateKey: CryptoKey
  publicKey: CryptoKey
  publicJwk: P256PublicJwk
  createdAt: number
}

type SessionRecord = {
  /** A chat id, or PENDING_QUEUE_ID until the user is matched. */
  id: string
  privateKey: CryptoKey
  publicKey: CryptoKey
  publicJwk: P256PublicJwk
  /** The user id that `signature` binds this key to. */
  userId: string
  signature: string
  createdAt: number
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'))
  })
}

/**
 * One key database. The app uses the default instance; the self-test opens separate ones
 * to act as two independent devices.
 *
 * Web Crypto calls must never be awaited inside a transaction: IndexedDB commits a
 * transaction as soon as it goes idle.
 */
export class CryptoVault {
  readonly name: string
  #db: Promise<IDBDatabase> | null = null

  constructor(name: string) {
    this.name = name
  }

  #open(): Promise<IDBDatabase> {
    this.#db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, VAULT_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(IDENTITY_STORE)) {
          db.createObjectStore(IDENTITY_STORE, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
          db.createObjectStore(SESSIONS_STORE, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => {
        const db = request.result
        const forget = () => {
          this.#db = null
        }
        db.onversionchange = () => {
          db.close()
          forget()
        }
        db.onclose = forget
        resolve(db)
      }
      request.onerror = () => {
        this.#db = null
        reject(request.error ?? new Error('Could not open the key vault.'))
      }
    })
    return this.#db
  }

  /** Runs `work` in one transaction and resolves only once it has been committed. */
  async #transact<T>(
    storeName: string,
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const db = await this.#open()
    const transaction = db.transaction(storeName, mode)
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Key vault transaction was aborted.'))
    })
    const [result] = await Promise.all([work(transaction.objectStore(storeName)), committed])
    return result
  }

  readIdentity(): Promise<IdentityRecord | undefined> {
    return this.#transact(IDENTITY_STORE, 'readonly', (store) =>
      requestToPromise<IdentityRecord | undefined>(store.get(IDENTITY_ID)),
    )
  }

  /** Stores the candidate unless another tab got there first; returns whichever won. */
  insertIdentityIfAbsent(candidate: IdentityRecord): Promise<IdentityRecord> {
    return this.#transact(IDENTITY_STORE, 'readwrite', async (store) => {
      const existing = await requestToPromise<IdentityRecord | undefined>(store.get(IDENTITY_ID))
      if (existing) return existing
      await requestToPromise(store.put(candidate))
      return candidate
    })
  }

  readSession(id: string): Promise<SessionRecord | undefined> {
    return this.#transact(SESSIONS_STORE, 'readonly', (store) =>
      requestToPromise<SessionRecord | undefined>(store.get(id)),
    )
  }

  async writeSession(record: SessionRecord): Promise<void> {
    await this.#transact(SESSIONS_STORE, 'readwrite', (store) =>
      requestToPromise(store.put(record)),
    )
  }

  /** Atomic move: a crash can never leave the key under neither id. */
  promotePending(chatId: string): Promise<SessionRecord | undefined> {
    return this.#transact(SESSIONS_STORE, 'readwrite', async (store) => {
      const existing = await requestToPromise<SessionRecord | undefined>(store.get(chatId))
      if (existing) return existing
      const pending = await requestToPromise<SessionRecord | undefined>(store.get(PENDING_QUEUE_ID))
      if (!pending) return undefined
      const promoted: SessionRecord = { ...pending, id: chatId }
      await requestToPromise(store.put(promoted))
      await requestToPromise(store.delete(PENDING_QUEUE_ID))
      return promoted
    })
  }

  /** Closes and permanently deletes the whole database. */
  async destroy(): Promise<void> {
    if (this.#db) {
      const db = await this.#db
      db.close()
      this.#db = null
    }
    await requestToPromise(indexedDB.deleteDatabase(this.name))
  }
}

export const defaultVault = new CryptoVault(VAULT_DB_NAME)

// -----------------------------------------------------------------------------
// Identity (ECDSA)
// -----------------------------------------------------------------------------

export type IdentityKeyPair = {
  /** Opaque and non-extractable. */
  privateKey: CryptoKey
  publicKey: CryptoKey
  publicJwk: P256PublicJwk
  createdAt: Date
}

export async function getOrCreateIdentityKeyPair(
  vault: CryptoVault = defaultVault,
): Promise<IdentityKeyPair> {
  const webCrypto = subtle()
  let record = await vault.readIdentity()
  if (!record) {
    const pair = await webCrypto.generateKey(ECDSA_KEY, false, ['sign', 'verify'])
    record = await vault.insertIdentityIfAbsent({
      id: IDENTITY_ID,
      privateKey: pair.privateKey,
      publicKey: pair.publicKey,
      publicJwk: await exportPublicJwk(pair.publicKey),
      createdAt: Date.now(),
    })
  }
  return {
    privateKey: record.privateKey,
    publicKey: record.publicKey,
    publicJwk: record.publicJwk,
    createdAt: new Date(record.createdAt),
  }
}

/** Short display form of one public key: the first 16 bytes of its SHA-256, in hex. */
export async function getKeyFingerprint(publicJwk: P256PublicJwk): Promise<string> {
  const raw = await publicJwkToRaw(publicJwk, 'ECDSA')
  const digest = new Uint8Array(await subtle().digest('SHA-256', raw))
  const hex = Array.from(digest.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return (hex.match(/.{4}/g) ?? []).join(' ')
}

// -----------------------------------------------------------------------------
// Signed session keys (ECDH)
// -----------------------------------------------------------------------------

export type SignedEcdhPublicKey = {
  publicJwk: P256PublicJwk
  /** Base64 of the 64-byte (r || s) ECDSA signature. */
  signature: string
}

/**
 * canonicalEcdhPubRaw || utf8(userId). ECDSA with hash SHA-256 applies the SHA-256 itself,
 * so what is signed is SHA-256 of these bytes. The raw key has a fixed length, which makes
 * the concatenation unambiguous.
 */
function signedKeyMessage(ecdhPubRaw: Bytes, userId: string): Bytes {
  return concatBytes(ecdhPubRaw, utf8(userId))
}

/**
 * Generates and signs a fresh session key and stores it as the pending queue key.
 *
 * This REPLACES any earlier pending key. Call it once per new search. To call
 * find_or_enqueue_match again during the same search (the 8-second fallback, or after a
 * reload), reuse getPendingQueueKeyPair(): someone may already have matched with the key
 * that is in the queue, and replacing it would make that chat undecryptable.
 */
export async function createSignedQueueKeyPair(
  userId: string,
  vault: CryptoVault = defaultVault,
): Promise<SignedEcdhPublicKey> {
  if (!userId) throw new TypeError('createSignedQueueKeyPair needs a user id.')
  const identity = await getOrCreateIdentityKeyPair(vault)
  const pair = await subtle().generateKey(ECDH_KEY, false, ['deriveBits'])
  const publicJwk = await exportPublicJwk(pair.publicKey)
  const message = signedKeyMessage(await exportRawPoint(pair.publicKey), userId)
  const signature = bytesToBase64(
    new Uint8Array(await subtle().sign(ECDSA_SIGN, identity.privateKey, message)),
  )
  await vault.writeSession({
    id: PENDING_QUEUE_ID,
    privateKey: pair.privateKey,
    publicKey: pair.publicKey,
    publicJwk,
    userId,
    signature,
    createdAt: Date.now(),
  })
  return { publicJwk, signature }
}

/** The pending key already signed for this user, or null if there is none. */
export async function getPendingQueueKeyPair(
  userId: string,
  vault: CryptoVault = defaultVault,
): Promise<SignedEcdhPublicKey | null> {
  const pending = await vault.readSession(PENDING_QUEUE_ID)
  if (!pending || pending.userId !== userId) return null
  return { publicJwk: pending.publicJwk, signature: pending.signature }
}

/**
 * Re-keys the pending session key under its chat id. Safe to repeat: if the chat already
 * has a key, that key is kept and the pending key is left alone.
 */
export async function promotePendingKeyPairToChat(
  chatId: string,
  vault: CryptoVault = defaultVault,
): Promise<void> {
  if (!chatId || chatId === PENDING_QUEUE_ID) throw new TypeError('A real chat id is required.')
  if (!(await vault.promotePending(chatId))) {
    throw new MissingKeyError('There is no pending session key to assign to this chat.')
  }
}

/**
 * Checks that the peer's identity key signed this session key for this user id.
 * Resolves to true, or throws CryptoSecurityError. It never resolves to false, so a
 * caller that forgets to look at the result still cannot continue with a bad key.
 */
export async function verifyPeerEcdhSignature(
  peerIdentityJwk: P256PublicJwk,
  peerEcdhJwk: P256PublicJwk,
  peerUserId: string,
  signatureBase64: string,
): Promise<boolean> {
  const identityKey = await importPublicKey(peerIdentityJwk, 'ECDSA')
  const ecdhRaw = await publicJwkToRaw(peerEcdhJwk, 'ECDH')

  let signature: Bytes
  try {
    signature = base64ToBytes(signatureBase64)
  } catch (cause) {
    throw new CryptoSecurityError('SIGNATURE_INVALID', 'The key signature is not valid base64.', {
      cause,
    })
  }

  const valid =
    signature.length === SIGNATURE_BYTES &&
    (await subtle().verify(ECDSA_SIGN, identityKey, signature, signedKeyMessage(ecdhRaw, peerUserId)))
  if (!valid) {
    throw new CryptoSecurityError(
      'SIGNATURE_INVALID',
      'Security warning: this session key was not signed by your chat partner. Someone may be intercepting the connection.',
    )
  }
  return true
}

/**
 * Derives the chat's AES-256-GCM key. Call verifyPeerEcdhSignature() first.
 *
 *   ikm  = ECDH(my session private key, peer session public key)
 *   salt = utf8(chatId)
 *   info = sort(identityPubA, identityPubB) || sort(ecdhPubA, ecdhPubB)   (raw points)
 *
 * The "my" keys come from the server, so they are compared with the vault: a server that
 * misreports them is caught here instead of showing up as undecryptable messages.
 */
export async function deriveChatAesKey(
  chatId: string,
  myIdentityJwk: P256PublicJwk,
  peerIdentityJwk: P256PublicJwk,
  myEcdhJwk: P256PublicJwk,
  peerEcdhJwk: P256PublicJwk,
  vault: CryptoVault = defaultVault,
): Promise<CryptoKey> {
  const webCrypto = subtle()
  const [session, identity] = await Promise.all([vault.readSession(chatId), vault.readIdentity()])
  if (!session || !identity) {
    throw new MissingKeyError('The encryption key for this chat is not on this device.')
  }

  const peerEcdhKey = await importPublicKey(peerEcdhJwk, 'ECDH')
  const [myIdentityRaw, peerIdentityRaw, myEcdhRaw, peerEcdhRaw, vaultIdentityRaw, vaultEcdhRaw] =
    await Promise.all([
      publicJwkToRaw(myIdentityJwk, 'ECDSA'),
      publicJwkToRaw(peerIdentityJwk, 'ECDSA'),
      publicJwkToRaw(myEcdhJwk, 'ECDH'),
      exportRawPoint(peerEcdhKey),
      exportRawPoint(identity.publicKey),
      exportRawPoint(session.publicKey),
    ])

  if (
    compareBytes(myIdentityRaw, vaultIdentityRaw) !== 0 ||
    compareBytes(myEcdhRaw, vaultEcdhRaw) !== 0
  ) {
    throw new CryptoSecurityError(
      'LOCAL_KEY_MISMATCH',
      'Security warning: the keys recorded for you in this chat are not the keys on this device.',
    )
  }
  if (
    compareBytes(myIdentityRaw, peerIdentityRaw) === 0 ||
    compareBytes(myEcdhRaw, peerEcdhRaw) === 0
  ) {
    throw new CryptoSecurityError(
      'KEY_REFLECTION',
      'Security warning: your own key was presented as your chat partner’s key.',
    )
  }

  const sharedSecret = await webCrypto.deriveBits(
    { name: 'ECDH', public: peerEcdhKey },
    session.privateKey,
    256,
  )
  const hkdfKey = await webCrypto.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey'])
  return webCrypto.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: utf8(chatId),
      info: concatBytes(
        concatSorted(myIdentityRaw, peerIdentityRaw),
        concatSorted(myEcdhRaw, peerEcdhRaw),
      ),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

// -----------------------------------------------------------------------------
// Messages (AES-256-GCM)
// -----------------------------------------------------------------------------

export type MessageMeta = {
  chatId: string
  senderId: string
  msgId: string
  seqNum: number
}

type PayloadBase = {
  v: 1
  /** Same value as MessageMeta.seqNum. */
  seq: number
  /** Sender's clock, in milliseconds since the epoch. */
  ts: number
  replyToId?: string | null
}

/** How many choices the cards of each game have. */
const GAME_CHOICES = { wyr: 2, '2t1l': 3, rps: 3, mind: 4, quiz: 4, riddle: 4 } as const

export type IcebreakerGame = keyof typeof GAME_CHOICES

function isGame(value: unknown): value is IcebreakerGame {
  return typeof value === 'string' && Object.hasOwn(GAME_CHOICES, value)
}

/** What a message says, without the envelope fields the chat session fills in. */
export type MessageBody = { replyToId?: string | null } & (
  | { type: 'text'; text: string }
  | { type: 'sticker'; packId: string; stickerId: string; alt: string }
  | { type: 'gif'; gifId: string; url?: string; label: string }
  | {
      type: 'icebreaker_prompt'
      game: IcebreakerGame
      promptId: string
      question: string
      options: string[]
    }
  /** In 2 Truths 1 Lie, the author's own answer marks the lie. */
  | { type: 'icebreaker_answer'; targetMsgId: string; choiceIndex: number }
)

export type MessagePayload = PayloadBase & MessageBody

export type EncryptedMessage = {
  iv: string
  ciphertext: string
}

function messageAad({ chatId, senderId, msgId, seqNum }: MessageMeta): Bytes {
  if (!Number.isSafeInteger(seqNum) || seqNum < 1) {
    throw new RangeError('seqNum must be a positive integer.')
  }
  // A colon inside an id would let two different tuples produce the same AAD.
  if ([chatId, senderId, msgId].some((id) => !id || id.includes(':'))) {
    throw new TypeError('Message ids must be non-empty and must not contain ":".')
  }
  return utf8(`${chatId}:${senderId}:${msgId}:${seqNum}`)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Short strings only, so that a hostile peer cannot blow up the layout with a label. */
function isShortText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

function isEnvelope(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    value.v === 1 &&
    typeof value.seq === 'number' &&
    typeof value.ts === 'number' &&
    typeof value.type === 'string' &&
    (value.replyToId === undefined || value.replyToId === null || typeof value.replyToId === 'string')
  )
}

const BODY_CHECKS: Record<MessageBody['type'], (value: Record<string, unknown>) => boolean> = {
  text: (value) => typeof value.text === 'string',
  sticker: (value) =>
    isShortText(value.packId, 64) && isShortText(value.stickerId, 64) && isShortText(value.alt, 120),
  gif: (value) =>
    isShortText(value.gifId, 128) &&
    isShortText(value.label, 120) &&
    (value.url === undefined || isShortText(value.url, 1024)),
  icebreaker_prompt: (value) =>
    isGame(value.game) &&
    isShortText(value.promptId, 64) &&
    isShortText(value.question, 300) &&
    Array.isArray(value.options) &&
    value.options.length === GAME_CHOICES[value.game] &&
    value.options.every((option) => isShortText(option, 200)),
  icebreaker_answer: (value) =>
    isShortText(value.targetMsgId, 64) &&
    typeof value.choiceIndex === 'number' &&
    Number.isInteger(value.choiceIndex) &&
    value.choiceIndex >= 0 &&
    value.choiceIndex <= 3,
}

/** A peer can encrypt anything, so decrypted JSON is still untrusted input. */
function isMessagePayload(value: Record<string, unknown>): value is MessagePayload & Record<string, unknown> {
  const type = value.type as MessageBody['type']
  return Object.hasOwn(BODY_CHECKS, type) && BODY_CHECKS[type](value)
}

export async function encryptMessagePayload(
  aesKey: CryptoKey,
  meta: MessageMeta,
  payload: MessagePayload,
): Promise<EncryptedMessage> {
  if (payload.seq !== meta.seqNum) {
    throw new RangeError('payload.seq must equal meta.seqNum.')
  }
  const additionalData = messageAad(meta)
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    aesKey,
    utf8(JSON.stringify(payload)),
  )
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) }
}

export async function decryptMessagePayload(
  aesKey: CryptoKey,
  meta: MessageMeta,
  encrypted: EncryptedMessage,
): Promise<MessagePayload> {
  const additionalData = messageAad(meta)
  const webCrypto = subtle()

  let plaintext: ArrayBuffer
  try {
    const iv = base64ToBytes(encrypted.iv)
    if (iv.length !== IV_BYTES) throw new RangeError('Unexpected IV length.')
    plaintext = await webCrypto.decrypt(
      { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
      aesKey,
      base64ToBytes(encrypted.ciphertext),
    )
  } catch (cause) {
    throw new CryptoSecurityError(
      'DECRYPTION_FAILED',
      'This message failed its authenticity check and was not decrypted.',
      { cause },
    )
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext))
  } catch (cause) {
    throw new CryptoSecurityError('MALFORMED_PAYLOAD', 'The decrypted message is not readable.', {
      cause,
    })
  }
  if (!isEnvelope(parsed) || parsed.seq !== meta.seqNum) {
    throw new CryptoSecurityError('MALFORMED_PAYLOAD', 'The decrypted message has an unknown format.')
  }
  // Authentic, but from a newer version of the app.
  if (!Object.hasOwn(BODY_CHECKS, String(parsed.type))) {
    throw new CryptoSecurityError('UNSUPPORTED_PAYLOAD', 'This kind of message is not supported yet.')
  }
  if (!isMessagePayload(parsed)) {
    throw new CryptoSecurityError('MALFORMED_PAYLOAD', 'The decrypted message has an unknown format.')
  }
  return parsed
}

// -----------------------------------------------------------------------------
// Safety Number
// -----------------------------------------------------------------------------

export type SafetyFingerprint = {
  /** 12 blocks of 5 digits. This is the value to compare for a real guarantee. */
  blocks: string[]
  /** The same 60 digits, separated by spaces. */
  safetyNumber: string
  /**
   * 4 emojis for a quick glance. They carry only 32 bits, which a determined attacker
   * could brute-force, so they complement the digits and do not replace them.
   */
  emojis: string[]
}

/** Identical for both peers, whichever order the two identity keys are passed in. */
export async function generateSafetyFingerprint(
  identityPubA: P256PublicJwk,
  identityPubB: P256PublicJwk,
): Promise<SafetyFingerprint> {
  const [rawA, rawB] = await Promise.all([
    publicJwkToRaw(identityPubA, 'ECDSA'),
    publicJwkToRaw(identityPubB, 'ECDSA'),
  ])
  const digest = new Uint8Array(await subtle().digest('SHA-256', concatSorted(rawA, rawB)))

  // The 256-bit digest as an integer mod 10^60: ~199 bits, with negligible modulo bias.
  const asInteger = digest.reduce((total, byte) => (total << 8n) | BigInt(byte), 0n)
  const digits = (asInteger % 10n ** 60n).toString().padStart(60, '0')
  const blocks = digits.match(/\d{5}/g) ?? []

  const emojis = Array.from(digest.subarray(0, 4), (byte) => {
    const emoji = FINGERPRINT_EMOJIS[byte]
    if (!emoji) throw new Error('The fingerprint emoji table must have 256 entries.')
    return emoji
  })

  return { blocks, safetyNumber: blocks.join(' '), emojis }
}
