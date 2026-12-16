/**
 * Everything Amaze Chat keeps on this device outside the key vault, plus the zero-login
 * session bootstrap.
 *
 *   localStorage   profile and app preferences, recent chats, read markers
 *   IndexedDB      decrypted message cache (amazechat-local-cache)
 */
import type { User } from '@supabase/supabase-js'
import type {
  Gender,
  InterestAudience,
  MessageReactions,
  P256PublicJwk,
  SeekingGender,
  UserInsert,
  VisibleUserRow,
} from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import {
  defaultVault,
  getOrCreateIdentityKeyPair,
  type IdentityKeyPair,
  type MessagePayload,
} from './crypto.ts'
import { getSupabase } from './supabase.ts'
import { getCaptchaToken } from './turnstile.ts'

// -----------------------------------------------------------------------------
// Profile
// -----------------------------------------------------------------------------

export const GENDERS: readonly Gender[] = ['male', 'female', 'nonbinary', 'unspecified']
export const INTEREST_AUDIENCES: readonly InterestAudience[] = ['everyone', 'friends', 'nobody']
export const SEEKING_GENDERS: readonly SeekingGender[] = ['any', 'male', 'female', 'nonbinary']

export const REGIONS = [
  'GLOBAL',
  'NORTH_AMERICA',
  'EUROPE',
  'ASIA',
  'SOUTH_AMERICA',
  'OCEANIA',
  'AFRICA',
] as const
export type Region = (typeof REGIONS)[number]

export const MAX_ALIAS_LENGTH = 32
/** Lobby limit. The database accepts up to 20. */
export const MAX_INTERESTS = 10
export const MAX_INTEREST_LENGTH = 32
/** People, not chats: someone met twice is listed once. */
export const MAX_RECENT_CHATS = 40

export type DeviceProfile = {
  alias: string
  /** Given by the server, so it is null until the first connection. */
  username: string | null
  avatarSeed: string
  gender: Gender
  seekingGender: SeekingGender
  region: Region
  /** Every tag shown in the lobby, in the order it was added. */
  interests: string[]
  /** The subset of `interests` that is switched off and not used for matching. */
  pausedInterests: string[]
  /** Who may see the interests, and whose interests this user may see. */
  interestsVisibleTo: InterestAudience
  /** 18+ confirmation and acceptance of the Terms and Privacy Policy. */
  termsAccepted: boolean
  termsAcceptedAt: string | null
}

const PROFILE_KEY = `${STORAGE_NAMESPACE}:profile`

const ALIAS_ADJECTIVES = [
  'Amber', 'Brave', 'Calm', 'Clever', 'Cosmic', 'Curious', 'Gentle', 'Golden',
  'Happy', 'Lucky', 'Mellow', 'Misty', 'Quiet', 'Swift', 'Velvet', 'Witty',
] as const
const ALIAS_NOUNS = [
  'Badger', 'Comet', 'Falcon', 'Fox', 'Heron', 'Koala', 'Lynx', 'Maple',
  'Otter', 'Owl', 'Panda', 'Raven', 'River', 'Sparrow', 'Tiger', 'Willow',
] as const

function pickRandom<T>(items: readonly [T, ...T[]]): T {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
  return items[value % items.length] ?? items[0]
}

export function randomAlias(): string {
  return `${pickRandom(ALIAS_ADJECTIVES)} ${pickRandom(ALIAS_NOUNS)}`
}

function readJson(key: string): unknown {
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null // A corrupt entry is treated as absent and rewritten on the next save.
  }
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((option) => option === value) ?? fallback
}

/** Same rules as app_private.normalize_interests() in supabase/migration.sql, with a lower cap. */
export function normalizeInterests(interests: readonly string[]): string[] {
  const unique = new Set<string>()
  for (const interest of interests) {
    const collapsed = interest.replace(/\s+/g, ' ').trim().toLowerCase()
    const tag = Array.from(collapsed).slice(0, MAX_INTEREST_LENGTH).join('').trim()
    if (tag) unique.add(tag)
  }
  return [...unique].slice(0, MAX_INTERESTS)
}

function readTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return normalizeInterests(value.filter((item): item is string => typeof item === 'string'))
}

/** The tags used for matching: everything in the lobby that is not paused. */
export function getActiveInterests(profile: DeviceProfile): string[] {
  return profile.interests.filter((tag) => !profile.pausedInterests.includes(tag))
}

function cleanAlias(alias: string): string {
  return Array.from(alias.trim()).slice(0, MAX_ALIAS_LENGTH).join('').trim()
}

/** Reads the saved profile, repairing missing or invalid fields, and saves the result. */
export function loadProfile(): DeviceProfile {
  const stored = readJson(PROFILE_KEY)
  const raw: Partial<Record<keyof DeviceProfile, unknown>> =
    typeof stored === 'object' && stored !== null ? stored : {}

  const termsAcceptedAt =
    raw.termsAccepted === true &&
    typeof raw.termsAcceptedAt === 'string' &&
    !Number.isNaN(Date.parse(raw.termsAcceptedAt))
      ? raw.termsAcceptedAt
      : null

  const interests = readTags(raw.interests)
  const profile: DeviceProfile = {
    alias:
      (typeof raw.alias === 'string' && cleanAlias(raw.alias)) ||
      randomAlias(),
    username: typeof raw.username === 'string' ? raw.username : null,
    avatarSeed:
      typeof raw.avatarSeed === 'string' && raw.avatarSeed.length > 0 && raw.avatarSeed.length <= 64
        ? raw.avatarSeed
        : crypto.randomUUID(),
    gender: oneOf(raw.gender, GENDERS, 'unspecified'),
    seekingGender: oneOf(raw.seekingGender, SEEKING_GENDERS, 'any'),
    region: oneOf(raw.region, REGIONS, 'GLOBAL'),
    interests,
    pausedInterests: readTags(raw.pausedInterests).filter((tag) => interests.includes(tag)),
    interestsVisibleTo: oneOf(raw.interestsVisibleTo, INTEREST_AUDIENCES, 'friends'),
    termsAccepted: termsAcceptedAt !== null,
    termsAcceptedAt,
  }
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  return profile
}

export type ProfilePatch = Partial<Omit<DeviceProfile, 'termsAccepted' | 'termsAcceptedAt'>>

export function saveProfile(patch: ProfilePatch): DeviceProfile {
  const current = loadProfile()
  const next: DeviceProfile = { ...current, ...patch }
  next.alias = cleanAlias(next.alias) || current.alias
  next.interests = normalizeInterests(next.interests)
  next.pausedInterests = next.pausedInterests.filter((tag) => next.interests.includes(tag))
  localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
  return next
}

/** Records the moment of acceptance, or withdraws it. */
export function setTermsAccepted(accepted: boolean): DeviceProfile {
  const next: DeviceProfile = {
    ...loadProfile(),
    termsAccepted: accepted,
    termsAcceptedAt: accepted ? new Date().toISOString() : null,
  }
  localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
  return next
}

// -----------------------------------------------------------------------------
// Recent chats
// -----------------------------------------------------------------------------

/** An ended random chat, as listed in the drawer. */
export type RecentChat = {
  chatId: string
  person: { id: string; alias: string; avatarSeed: string }
  endedAt: string
  endedByMe: boolean
  sharedInterests: string[]
}

const HISTORY_KEY = `${STORAGE_NAMESPACE}:history`

/** The list as it was last seen, so that the drawer has something to show at once. */
export function getSavedHistory(): RecentChat[] {
  const stored = readJson(HISTORY_KEY)
  if (!Array.isArray(stored)) return []
  return stored.filter(
    (item): item is RecentChat =>
      typeof item === 'object' &&
      item !== null &&
      typeof item.chatId === 'string' &&
      typeof item.endedAt === 'string' &&
      typeof item.person?.id === 'string' &&
      typeof item.person.alias === 'string' &&
      typeof item.person.avatarSeed === 'string' &&
      Array.isArray(item.sharedInterests),
  )
}

export function saveHistory(chats: readonly RecentChat[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(chats))
}

// -----------------------------------------------------------------------------
// Read markers: how far this device has read, per chat. Never sent anywhere.
// -----------------------------------------------------------------------------

export const READ_MARKERS_KEY = `${STORAGE_NAMESPACE}:read`
const MAX_READ_MARKERS = 300

function readMarkers(): Record<string, string> {
  const stored = readJson(READ_MARKERS_KEY)
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
  return Object.fromEntries(
    Object.entries(stored).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

/** Server time of the newest message seen in this chat, or null. */
export function getReadMarker(chatId: string): string | null {
  return readMarkers()[chatId] ?? null
}

/** Returns false when the chat was already read up to there. */
export function setReadMarker(chatId: string, at: string): boolean {
  const { [chatId]: previous, ...others } = readMarkers()
  if (previous && compareTimestamps(previous, at) >= 0) return false
  // The newest marker goes last, so the oldest ones are dropped first.
  const entries = [...Object.entries(others), [chatId, at] as const].slice(-MAX_READ_MARKERS)
  localStorage.setItem(READ_MARKERS_KEY, JSON.stringify(Object.fromEntries(entries)))
  return true
}

// -----------------------------------------------------------------------------
// Decrypted message cache
// -----------------------------------------------------------------------------

/** Compares two server timestamps. Postgres has microseconds, which Date.parse drops. */
export function compareTimestamps(a: string, b: string): number {
  const byMilliseconds = Date.parse(a) - Date.parse(b)
  if (byMilliseconds !== 0 || Number.isNaN(byMilliseconds)) return byMilliseconds || 0
  const fraction = (value: string) => Number((/\.(\d+)/.exec(value)?.[1] ?? '').padEnd(6, '0').slice(0, 6))
  return fraction(a) - fraction(b)
}

const CACHE_DB_NAME = `${STORAGE_NAMESPACE}-local-cache`
const CACHE_DB_VERSION = 1
const MESSAGES_STORE = 'messages'
const CHAT_ORDER_INDEX = 'by_chat_created'

export type CachedMessage = {
  id: string
  chatId: string
  senderId: string
  seqNum: number
  /** Null for a message that was deleted for both users. */
  payload: MessagePayload | null
  isEdited: boolean
  /** Missing on entries cached before reactions existed. */
  reactions?: MessageReactions
  /** Server timestamps (ISO). updatedAt tells whether a cached copy is stale. */
  createdAt: string
  updatedAt: string
}

let cacheDb: Promise<IDBDatabase> | null = null

function openCache(): Promise<IDBDatabase> {
  cacheDb ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(MESSAGES_STORE, { keyPath: 'id' })
      store.createIndex(CHAT_ORDER_INDEX, ['chatId', 'createdAt', 'seqNum'])
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        cacheDb = null
      }
      db.onclose = () => {
        cacheDb = null
      }
      resolve(db)
    }
    request.onerror = () => {
      cacheDb = null
      reject(request.error ?? new Error('Could not open the message cache.'))
    }
  })
  return cacheDb
}

/** Every key of one chat: [chatId] sorts before, and [chatId, []] after, all its entries. */
function chatRange(chatId: string): IDBKeyRange {
  return IDBKeyRange.bound([chatId], [chatId, []])
}

async function runCacheTransaction(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => void,
): Promise<void> {
  const db = await openCache()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(MESSAGES_STORE, mode)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Message cache transaction was aborted.'))
    work(transaction.objectStore(MESSAGES_STORE))
  })
}

/**
 * Inserts or replaces messages by id. An older version never replaces a newer one: the open
 * chat and the friends list both write here, and a late write must not bring back the text
 * of a message that was deleted in the meantime.
 */
export function cacheMessages(messages: readonly CachedMessage[]): Promise<void> {
  return runCacheTransaction('readwrite', (store) => {
    for (const message of messages) {
      const existing: IDBRequest<CachedMessage | undefined> = store.get(message.id)
      existing.onsuccess = () => {
        const known = existing.result
        if (!known || compareTimestamps(message.updatedAt, known.updatedAt) >= 0) store.put(message)
      }
    }
  })
}

/** The newest cached messages of a chat, newest first. */
export async function getLatestCachedMessages(chatId: string, limit: number): Promise<CachedMessage[]> {
  const result: CachedMessage[] = []
  await runCacheTransaction('readonly', (store) => {
    const request = store.index(CHAT_ORDER_INDEX).openCursor(chatRange(chatId), 'prev')
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      result.push(cursor.value as CachedMessage)
      if (result.length < limit) cursor.continue()
    }
  })
  return result
}

/** All cached messages of a chat, oldest first. */
export async function getCachedMessages(chatId: string): Promise<CachedMessage[]> {
  let result: CachedMessage[] = []
  await runCacheTransaction('readonly', (store) => {
    const request: IDBRequest<CachedMessage[]> = store
      .index(CHAT_ORDER_INDEX)
      .getAll(chatRange(chatId))
    request.onsuccess = () => {
      result = request.result
    }
  })
  return result
}

export function clearCachedMessages(chatId: string): Promise<void> {
  return runCacheTransaction('readwrite', (store) => {
    const request = store.index(CHAT_ORDER_INDEX).openCursor(chatRange(chatId))
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      cursor.delete()
      cursor.continue()
    }
  })
}

// -----------------------------------------------------------------------------
// Zero-login session bootstrap
// -----------------------------------------------------------------------------

/** Explicit, so a future server-only column cannot break or leak through select('*'). */
export const USER_COLUMNS =
  'id, identity_pubkey_jwk, alias, username, avatar_seed, gender, karma_score, last_seen_at, created_at'

export class TermsNotAcceptedError extends Error {
  override readonly name = 'TermsNotAcceptedError'
}

export type BootstrapStage = 'sign-in' | 'profile'

/** Carries the provider's error code so the UI can explain how to fix the setup. */
export class BootstrapError extends Error {
  override readonly name = 'BootstrapError'
  readonly stage: BootstrapStage
  readonly code: string | null
  constructor(stage: BootstrapStage, message: string, code: string | null) {
    super(message)
    this.stage = stage
    this.code = code
  }
}

export type DeviceSession = {
  userId: string
  identity: IdentityKeyPair
  profile: DeviceProfile
  /** The row as stored by the database and read back under RLS. */
  userRow: VisibleUserRow
  /** True when this call created the anonymous user rather than resuming one. */
  isNewUser: boolean
}

async function ensureAnonymousUser(): Promise<{ user: User; isNewUser: boolean }> {
  const { auth } = getSupabase()
  const existing = await auth.getSession()
  if (existing.error) {
    throw new BootstrapError('sign-in', existing.error.message, existing.error.code ?? null)
  }
  if (existing.data.session) return { user: existing.data.session.user, isNewUser: false }

  const captchaToken = await getCaptchaToken()
  const created = await auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined)
  if (created.error) {
    throw new BootstrapError('sign-in', created.error.message, created.error.code ?? null)
  }
  if (!created.data.user) {
    throw new BootstrapError('sign-in', 'Supabase returned no user for the anonymous sign-in.', null)
  }
  return { user: created.data.user, isNewUser: true }
}

function toUserInsert(
  userId: string,
  profile: DeviceProfile,
  identityJwk: P256PublicJwk,
  termsAcceptedAt: string,
): UserInsert {
  return {
    id: userId,
    identity_pubkey_jwk: identityJwk,
    alias: profile.alias,
    avatar_seed: profile.avatarSeed,
    gender: profile.gender,
    seeking_gender: profile.seekingGender,
    region: profile.region,
    interests: getActiveInterests(profile),
    interests_visible_to: profile.interestsVisibleTo,
    terms_accepted_at: termsAcceptedAt,
  }
}

const FOREIGN_KEY_VIOLATION = '23503'
const UNIQUE_VIOLATION = '23505'

async function runBootstrap(): Promise<DeviceSession> {
  const supabase = getSupabase()
  const profile = loadProfile()
  if (!profile.termsAccepted || !profile.termsAcceptedAt) {
    // Product rule: no device identity exists before the 18+ and Terms confirmation.
    throw new TermsNotAcceptedError('Confirm that you are 18+ and accept the Terms first.')
  }

  let { user, isNewUser } = await ensureAnonymousUser()
  const identity = await getOrCreateIdentityKeyPair()

  // Not an upsert: that would need permission to read the private columns, which nobody has.
  const writeProfile = async (userId: string, termsAcceptedAt: string) => {
    const { id, ...row } = toUserInsert(userId, profile, identity.publicJwk, termsAcceptedAt)
    const table = () => supabase.from('users')
    const update = () => table().update(row).eq('id', id).select(USER_COLUMNS).maybeSingle()
    if (!isNewUser) {
      const updated = await update()
      if (updated.data || updated.error) return updated
    }
    const inserted = await table().insert({ id, ...row }).select(USER_COLUMNS).maybeSingle()
    // Another tab was a moment faster.
    return inserted.error?.code === UNIQUE_VIOLATION ? update() : inserted
  }

  let result = await writeProfile(user.id, profile.termsAcceptedAt)
  if (result.error?.code === FOREIGN_KEY_VIOLATION && !isNewUser) {
    // The saved session belongs to a user that was deleted on the server, for example by
    // an anonymous-user cleanup. That account is gone, so start a fresh one.
    await supabase.auth.signOut({ scope: 'local' })
    ;({ user, isNewUser } = await ensureAnonymousUser())
    result = await writeProfile(user.id, profile.termsAcceptedAt)
  }
  if (result.error) {
    throw new BootstrapError('profile', result.error.message, result.error.code || null)
  }
  if (!result.data) throw new BootstrapError('profile', 'The server did not return the profile.', null)

  return { userId: user.id, identity, profile, userRow: result.data, isNewUser }
}

let inFlightBootstrap: Promise<DeviceSession> | null = null

/**
 * Signs in anonymously if needed, loads or creates the identity key and saves the
 * profile. Concurrent calls share one run, so React StrictMode or a double click cannot
 * create two anonymous users.
 */
export function bootstrapDeviceSession(): Promise<DeviceSession> {
  inFlightBootstrap ??= runBootstrap().finally(() => {
    inFlightBootstrap = null
  })
  return inFlightBootstrap
}

/** Saves lobby edits to public.users. The name is not among them: see changeName(). */
export async function pushProfile(userId: string, profile: DeviceProfile): Promise<void> {
  const { error } = await getSupabase()
    .from('users')
    .update({
      avatar_seed: profile.avatarSeed,
      gender: profile.gender,
      seeking_gender: profile.seekingGender,
      region: profile.region,
      interests: getActiveInterests(profile),
      interests_visible_to: profile.interestsVisibleTo,
    })
    .eq('id', userId)
  if (error) throw new BootstrapError('profile', error.message, error.code || null)
}

// -----------------------------------------------------------------------------
// Reset
// -----------------------------------------------------------------------------

/** Deletes every key, message and setting on this device. The caller signs out first. */
export async function eraseDeviceData(): Promise<void> {
  await defaultVault.destroy()
  if (cacheDb) (await cacheDb).close()
  cacheDb = null
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(CACHE_DB_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Could not delete the message cache.'))
  })
  localStorage.clear()
  sessionStorage.clear()
}
