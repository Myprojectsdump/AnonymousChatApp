/**
 * One end-to-end encrypted 1-on-1 chat: key verification, history, live delivery, sending
 * and the explicit Skip.
 *
 * Nothing in here ends a chat except skipCurrentChat(). Closing the tab, losing the network
 * and dispose() only stop this device from listening.
 */
import type {
  ChatRow,
  ChatType,
  MessageReactions,
  MessageRow,
  MessageUpdate,
  P256PublicJwk,
} from '../types/database.ts'
import {
  CryptoSecurityError,
  MissingKeyError,
  decryptMessagePayload,
  deriveChatAesKey,
  encryptMessagePayload,
  generateSafetyFingerprint,
  getPendingQueueKeyPair,
  promotePendingKeyPairToChat,
  verifyPeerEcdhSignature,
  type MessageBody,
  type MessagePayload,
  type SafetyFingerprint,
} from './crypto.ts'
import { bodyContainsLink, containsLink } from './links.ts'
import { openRealtimeFeed, type RealtimeFeed, type RealtimeHealth } from './realtime.ts'
import {
  cacheMessages,
  compareTimestamps,
  getCachedMessages,
  type CachedMessage,
  type DeviceSession,
} from './storage.ts'
import { Store } from './store.ts'
import { explainSupabaseError, getSupabase } from './supabase.ts'

/** In UTF-16 units. Far below the database's ciphertext limit, even for 4-byte characters. */
export const MAX_MESSAGE_LENGTH = 2_000

export const CHAT_COLUMNS =
  'id, user_a, user_b, user_a_ecdh_pub, user_b_ecdh_pub, user_a_sig, user_b_sig, chat_type, status, shared_interests, ended_by, created_at, last_message_at, ended_at'
export const MESSAGE_COLUMNS =
  'id, chat_id, sender_id, seq_num, iv, ciphertext, reactions, is_edited, is_deleted, created_at, updated_at'

/** Below PostgREST's default cap of 1000 rows per response. */
const PAGE_SIZE = 500
/** updated_at is set before commit, so a late commit can be slightly older than rows already read. */
const CURSOR_OVERLAP_MS = 60_000
const TICK_MS = 5_000
/** While Realtime is live, refresh only on every sixth tick (30 s) as a safety net. */
const TICKS_PER_LIVE_REFRESH = 6
const SEND_ATTEMPTS = 3
/** Ignore absurd peer sequence numbers, which would otherwise exhaust our own counter. */
const MAX_TRUSTED_SEQ = 1_000_000_000_000
const UNIQUE_VIOLATION = '23505'
/** While someone keeps typing, say so this often. */
const TYPING_INTERVAL_MS = 2_000
/** Longer than the interval, so one lost event does not make the indicator flicker. */
const TYPING_TIMEOUT_MS = 5_000
/** A reload or a moment without signal is not worth telling. */
const AWAY_GRACE_MS = 6_000

/** The reactions accepted by toggle_message_reaction() in supabase/migration.sql. */
export const REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '🔥', '👍'] as const
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number]

// -----------------------------------------------------------------------------
// Chat rows
// -----------------------------------------------------------------------------

function throwOnError(error: { message: string; code: string } | null): void {
  if (error) throw new Error(explainSupabaseError(error.message, error.code || null))
}

/** The user's active random chat, however old it is, or null. */
export async function findActiveRandomChat(userId: string): Promise<ChatRow | null> {
  const { data, error } = await getSupabase()
    .from('chats')
    .select(CHAT_COLUMNS)
    .eq('status', 'active')
    .eq('chat_type', 'random')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  throwOnError(error)
  return data
}

function sameKey(a: P256PublicJwk, b: P256PublicJwk): boolean {
  return a.x === b.x && a.y === b.y
}

/**
 * Promotes the pending queue key to this chat, but only if it is the key the chat was
 * created with. That covers a match made while the app was closed, and it avoids attaching
 * an unrelated key to an old chat whose real key has been wiped.
 */
export async function claimSessionKey(
  chat: Pick<ChatRow, 'id' | 'user_a' | 'user_a_ecdh_pub' | 'user_b_ecdh_pub'>,
  userId: string,
): Promise<void> {
  const pending = await getPendingQueueKeyPair(userId)
  if (!pending) return
  const mine = chat.user_a === userId ? chat.user_a_ecdh_pub : chat.user_b_ecdh_pub
  if (sameKey(pending.publicJwk, mine)) await promotePendingKeyPairToChat(chat.id)
}

/** Ends a random chat. Safe to repeat. Blocking or removing a friend ends chats on the server. */
export async function skipCurrentChat(chatId: string, userId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('chats')
    .update({ status: 'ended', ended_by: userId, ended_at: new Date().toISOString() })
    .eq('id', chatId)
    .eq('status', 'active')
    // If the partner accepted a friend request a moment ago, this is a permanent chat now.
    .eq('chat_type', 'random')
  throwOnError(error)
}

/** Who the other person in a chat is, as the database describes them to this user. */
export type PartnerRow = { id: string; alias: string; avatar_seed: string; identity_pubkey_jwk: P256PublicJwk }

/**
 * Verifies the partner's signed key and derives the message key. Throws MissingKeyError when
 * this device no longer has its own key, and CryptoSecurityError when anything does not match.
 */
export async function deriveKeyForChat(
  chat: ChatRow,
  partner: PartnerRow,
  { userId, identity }: DeviceSession,
): Promise<CryptoKey> {
  const iAmA = chat.user_a === userId
  const partnerEcdh = iAmA ? chat.user_b_ecdh_pub : chat.user_a_ecdh_pub
  const myEcdh = iAmA ? chat.user_a_ecdh_pub : chat.user_b_ecdh_pub
  await claimSessionKey(chat, userId)
  await verifyPeerEcdhSignature(
    partner.identity_pubkey_jwk,
    partnerEcdh,
    partner.id,
    iAmA ? chat.user_b_sig : chat.user_a_sig,
  )
  return deriveChatAesKey(chat.id, identity.publicJwk, partner.identity_pubkey_jwk, myEcdh, partnerEcdh)
}

/** Authenticates and decrypts one row into the form kept on this device. */
export async function decryptRow(aesKey: CryptoKey, row: MessageRow): Promise<CachedMessage> {
  const payload = row.is_deleted
    ? null
    : await decryptMessagePayload(
        aesKey,
        { chatId: row.chat_id, senderId: row.sender_id, msgId: row.id, seqNum: row.seq_num },
        row,
      )
  return {
    id: row.id,
    chatId: row.chat_id,
    senderId: row.sender_id,
    seqNum: row.seq_num,
    payload,
    isEdited: row.is_edited,
    reactions: row.reactions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// -----------------------------------------------------------------------------
// Session state
// -----------------------------------------------------------------------------

export type ChatPartner = { id: string; alias: string; username: string; avatarSeed: string }

export type ReactionSummary = { emoji: ReactionEmoji; count: number; mine: boolean }

/**
 * `unsupported` comes from a newer app version; `unverified` failed its authenticity check;
 * `link` held a link, which this app never sends and never shows.
 */
export type MessageContent = MessageBody | { type: 'deleted' | 'unsupported' | 'unverified' | 'link' }

export type ChatMessage = {
  id: string
  mine: boolean
  seq: number
  createdAt: string
  updatedAt: string
  content: MessageContent
  isEdited: boolean
  reactions: readonly ReactionSummary[]
  delivery: 'sending' | 'sent' | 'failed'
}

type ServerReactions = { reactions: readonly ReactionSummary[]; updatedAt: string }

export type IcebreakerAnswer = { messageId: string; choice: number; delivery: ChatMessage['delivery'] }
/** Each person's first answer to one card. The UI hides the partner's until both exist. */
export type IcebreakerAnswers = { mine: IcebreakerAnswer | null; partner: IcebreakerAnswer | null }

export type ChatSecurity =
  | { phase: 'checking' }
  | { phase: 'verified'; fingerprint: SafetyFingerprint }
  | { phase: 'tampered'; message: string }
  | { phase: 'missing-key' }

export type ChatState = {
  chatId: string
  /** Null until the chat row has been loaded. */
  chatType: ChatType | null
  createdAt: string | null
  endedAt: string | null
  status: 'active' | 'ended'
  endedBy: 'me' | 'partner' | null
  partner: ChatPartner | null
  sharedInterests: string[]
  security: ChatSecurity
  /** In display order, without icebreaker answers, which belong to their card. */
  messages: ChatMessage[]
  /** By the id of the icebreaker_prompt message. */
  answers: ReadonlyMap<string, IcebreakerAnswers>
  partnerTyping: boolean
  /** Whether the other person has the app open. Null while nobody can tell. */
  partnerOnline: boolean | null
  historyLoaded: boolean
  connection: RealtimeHealth
  /** Set while the chat cannot be loaded or refreshed. Retries continue by themselves. */
  problem: string | null
}

function compareMessages(a: ChatMessage, b: ChatMessage): number {
  return (
    a.seq - b.seq ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

/** The body of a decrypted payload: everything except the envelope. */
export function bodyOf(payload: MessagePayload | null): MessageContent {
  if (!payload) return { type: 'deleted' }
  const { v: _v, seq: _seq, ts: _ts, ...body } = payload
  return bodyContainsLink(body) ? { type: 'link' } : body
}

function isBody(content: MessageContent): content is MessageBody {
  return !['deleted', 'unsupported', 'unverified', 'link'].includes(content.type)
}

function summarizeReactions(reactions: MessageReactions | undefined, userId: string): ReactionSummary[] {
  return REACTION_EMOJIS.flatMap((emoji) => {
    const users = reactions?.[emoji]
    if (!Array.isArray(users) || users.length === 0) return []
    return [{ emoji, count: users.length, mine: users.includes(userId) }]
  })
}

function toggleOwnReaction(current: readonly ReactionSummary[], emoji: ReactionEmoji): ReactionSummary[] {
  return REACTION_EMOJIS.flatMap((candidate) => {
    const entry = current.find((item) => item.emoji === candidate)
    if (candidate !== emoji) return entry ? [entry] : []
    if (!entry) return [{ emoji, count: 1, mine: true }]
    const count = entry.count + (entry.mine ? -1 : 1)
    return count > 0 ? [{ emoji, count, mine: !entry.mine }] : []
  })
}

export class ChatSession extends Store<ChatState> {
  readonly chatId: string
  readonly #device: DeviceSession
  readonly #messages = new Map<string, ChatMessage>()
  #aesKey: CryptoKey | null = null
  #feed: RealtimeFeed | null = null
  #ticker: ReturnType<typeof setInterval> | undefined
  #ticks = 0
  #disposed = false
  /** Newest updated_at returned by a completed fetch. Live rows do not move it. */
  #cursor: string | null = null
  #maxSeq = 0
  #refreshing: Promise<void> | null = null
  #refreshAgain = false
  #sendQueue: Promise<void> = Promise.resolve()
  #reactionQueue: Promise<void> = Promise.resolve()
  /** Messages with reaction taps the server has not confirmed, and the newest state it sent. */
  readonly #pendingReactions = new Map<string, { taps: number; latest: ServerReactions | null }>()
  #typingSentAt = 0
  #typingTimer: ReturnType<typeof setTimeout> | undefined
  #awayTimer: ReturnType<typeof setTimeout> | undefined

  constructor(chatId: string, device: DeviceSession) {
    super({
      chatId,
      chatType: null,
      createdAt: null,
      endedAt: null,
      status: 'active',
      endedBy: null,
      partner: null,
      sharedInterests: [],
      security: { phase: 'checking' },
      messages: [],
      answers: new Map(),
      partnerTyping: false,
      partnerOnline: null,
      historyLoaded: false,
      connection: 'connecting',
      problem: null,
    })
    this.chatId = chatId
    this.#device = device
  }

  #patch(patch: Partial<ChatState>): void {
    if (!this.#disposed) this.setState({ ...this.getSnapshot(), ...patch })
  }

  #publishMessages(): void {
    const ordered = [...this.#messages.values()].sort(compareMessages)
    const answers = new Map<string, IcebreakerAnswers>()
    const messages: ChatMessage[] = []
    for (const message of ordered) {
      if (message.content.type === 'icebreaker_prompt') {
        answers.set(message.id, { mine: null, partner: null })
      }
      if (message.content.type !== 'icebreaker_answer') messages.push(message)
    }
    for (const { id, mine, content, delivery } of ordered) {
      if (content.type !== 'icebreaker_answer') continue
      const entry = answers.get(content.targetMsgId)
      const prompt = this.#messages.get(content.targetMsgId)?.content
      const side = mine ? 'mine' : 'partner'
      // The first valid answer counts, so nobody can change their pick after the reveal.
      if (!entry || entry[side] || prompt?.type !== 'icebreaker_prompt') continue
      if (content.choiceIndex >= prompt.options.length) continue
      entry[side] = { messageId: id, choice: content.choiceIndex, delivery }
    }
    this.#patch({ messages, answers })
  }

  // --- lifecycle -------------------------------------------------------------

  start(): void {
    if (this.#feed || this.#disposed) return
    this.#feed = openRealtimeFeed({
      name: `chat:${this.chatId}`,
      shared: true,
      // Only these two know the name of this channel, so nobody else can see who is here.
      config: { presence: { key: this.#device.userId } },
      bind: (channel) => {
        const messages = {
          schema: 'public',
          table: 'messages',
          filter: `chat_id=eq.${this.chatId}`,
        } as const
        channel
          .on<MessageRow>('postgres_changes', { event: 'INSERT', ...messages }, ({ new: row }) => {
            // A delivered message answers "what are they typing".
            if (row.sender_id !== this.#device.userId) this.#setPartnerTyping(false)
            void this.#receive(row)
          })
          // Edits, deletions and reactions.
          .on<MessageRow>(
            'postgres_changes',
            { event: 'UPDATE', ...messages },
            ({ new: row }) => void this.#receive(row),
          )
          .on('presence', { event: 'sync' }, () => this.#notePresence(Object.keys(channel.presenceState())))
          .on('broadcast', { event: 'typing' }, ({ payload }: { payload?: unknown }) =>
            this.#receiveTyping(payload),
          )
          .on<ChatRow>(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'chats', filter: `id=eq.${this.chatId}` },
            ({ new: row }) => {
              const { status, chatType } = this.getSnapshot()
              // Every message also updates the chat row. Only these two changes matter here.
              if (row.status === status && row.chat_type === chatType) return
              this.#applyChat(row)
              // Refresh instead of stopping at once, so last-second messages still arrive.
              void this.refresh()
            },
          )
      },
      onReady: () => void this.refresh(),
      onSubscribed: (channel) => void channel.track({}),
      onHealth: (connection) => {
        this.#patch({ connection })
        if (connection !== 'down') return
        // Without a connection of our own, the other person only seems to be gone.
        clearTimeout(this.#awayTimer)
        this.#patch({ partnerOnline: null })
      },
    })
    this.#ticker = setInterval(() => this.#tick(), TICK_MS)
    document.addEventListener('visibilitychange', this.#onWake)
    window.addEventListener('online', this.#onOnline)
    void this.refresh()
  }

  /** Stops listening. Never changes the chat on the server. */
  dispose(): void {
    this.#stopListening()
    this.#disposed = true
    this.#aesKey = null
  }

  #notePresence(present: readonly string[]): void {
    clearTimeout(this.#awayTimer)
    if (present.some((id) => id !== this.#device.userId)) {
      this.#patch({ partnerOnline: true })
    } else if (this.getSnapshot().partnerOnline !== false) {
      this.#awayTimer = setTimeout(() => this.#patch({ partnerOnline: false, partnerTyping: false }), AWAY_GRACE_MS)
    }
  }

  #stopListening(): void {
    clearInterval(this.#ticker)
    clearTimeout(this.#awayTimer)
    this.#setPartnerTyping(false)
    document.removeEventListener('visibilitychange', this.#onWake)
    window.removeEventListener('online', this.#onOnline)
    this.#feed?.close()
    this.#feed = null
  }

  readonly #onWake = (): void => {
    if (document.visibilityState === 'visible') void this.refresh()
  }

  readonly #onOnline = (): void => {
    void this.refresh()
    for (const message of this.#messages.values()) {
      if (message.delivery === 'failed') this.retry(message.id)
    }
  }

  #tick(): void {
    this.#ticks += 1
    const { connection, problem } = this.getSnapshot()
    const healthy = connection === 'live' && !problem
    if (!healthy || this.#ticks % TICKS_PER_LIVE_REFRESH === 0) void this.refresh()
  }

  // --- loading and catching up -------------------------------------------------

  /** Loads whatever is still missing. Overlapping calls collapse into one extra run. */
  refresh(): Promise<void> {
    if (this.#refreshing) {
      this.#refreshAgain = true
      return this.#refreshing
    }
    this.#refreshing = this.#refreshUntilSettled().finally(() => {
      this.#refreshing = null
    })
    return this.#refreshing
  }

  async #refreshUntilSettled(): Promise<void> {
    do {
      this.#refreshAgain = false
      try {
        await this.#refreshOnce()
        this.#patch({ problem: null })
      } catch (error) {
        this.#patch({ problem: error instanceof Error ? error.message : String(error) })
      }
    } while (this.#refreshAgain && !this.#disposed)
  }

  async #refreshOnce(): Promise<void> {
    if (this.#disposed) return
    const { data: chat, error } = await getSupabase()
      .from('chats')
      .select(CHAT_COLUMNS)
      .eq('id', this.chatId)
      .maybeSingle()
    throwOnError(error)

    if (chat) {
      this.#applyChat(chat)
      if (this.getSnapshot().security.phase === 'checking') await this.#unlock(chat)
      if (this.#aesKey) await this.#fetchMessages(this.#aesKey)
    } else {
      // The partner's account was deleted, and this chat with it.
      this.#patch({ status: 'ended', endedBy: 'partner' })
    }

    if (this.getSnapshot().status === 'ended') this.#stopListening()
  }

  #applyChat(chat: ChatRow): void {
    this.#patch({
      chatType: chat.chat_type,
      createdAt: chat.created_at,
      endedAt: chat.ended_at,
      status: chat.status,
      endedBy:
        chat.status === 'active' ? null : chat.ended_by === this.#device.userId ? 'me' : 'partner',
      sharedInterests: chat.shared_interests,
    })
  }

  /** Verifies the partner's signed key, then derives the message key. Fails closed. */
  async #unlock(chat: ChatRow): Promise<void> {
    const { userId, identity } = this.#device
    const partnerId = chat.user_a === userId ? chat.user_b : chat.user_a
    const { data: partner, error } = await getSupabase()
      .from('users')
      .select('id, alias, username, avatar_seed, identity_pubkey_jwk')
      .eq('id', partnerId)
      .single()
    throwOnError(error)
    if (!partner) return
    this.#patch({
      partner: {
        id: partner.id,
        alias: partner.alias,
        username: partner.username,
        avatarSeed: partner.avatar_seed,
      },
    })

    try {
      const aesKey = await deriveKeyForChat(chat, partner, this.#device)
      const fingerprint = await generateSafetyFingerprint(
        identity.publicJwk,
        partner.identity_pubkey_jwk,
      )
      if (this.#disposed) return
      this.#aesKey = aesKey
      this.#patch({ security: { phase: 'verified', fingerprint } })
    } catch (cause) {
      if (cause instanceof MissingKeyError) {
        this.#patch({ security: { phase: 'missing-key' } })
        return
      }
      if (cause instanceof CryptoSecurityError) {
        this.#patch({ security: { phase: 'tampered', message: cause.message } })
        return
      }
      throw cause
    }

    // Show what this device has already decrypted while the network catches up.
    for (const cached of await this.#readCache()) {
      if (!this.#messages.has(cached.id)) this.#messages.set(cached.id, this.#fromCache(cached))
      this.#noteSeq(cached.seqNum)
    }
    this.#publishMessages()
  }

  async #fetchMessages(aesKey: CryptoKey): Promise<void> {
    const since = this.#cursor
      ? new Date(Date.parse(this.#cursor) - CURSOR_OVERLAP_MS).toISOString()
      : null
    let newest = this.#cursor
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = getSupabase().from('messages').select(MESSAGE_COLUMNS).eq('chat_id', this.chatId)
      // Covers new rows too, because a fresh row has updated_at = created_at.
      if (since) query = query.gte('updated_at', since)
      const { data, error } = await query
        .order('seq_num', { ascending: true })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      throwOnError(error)
      const rows = data ?? []
      await this.#ingest(aesKey, rows)
      for (const row of rows) {
        if (!newest || compareTimestamps(row.updated_at, newest) > 0) newest = row.updated_at
      }
      if (rows.length < PAGE_SIZE || this.#disposed) break
    }
    this.#cursor = newest
    this.#patch({ historyLoaded: true })
  }

  async #receive(row: MessageRow): Promise<void> {
    // Before the key is ready, the fetch that follows the unlock delivers this row.
    if (!this.#aesKey) return
    // Realtime leaves out column values when a row exceeds its payload limit.
    if (typeof row.ciphertext !== 'string' || typeof row.iv !== 'string') {
      await this.refresh()
      return
    }
    await this.#ingest(this.#aesKey, [row])
  }

  /** Decrypts new or changed rows, de-duplicating by id against optimistic sends. */
  async #ingest(aesKey: CryptoKey, rows: readonly MessageRow[]): Promise<void> {
    const changed = rows.filter((row) => {
      if (row.chat_id !== this.chatId) return false
      const known = this.#messages.get(row.id)
      const upToDate = known?.delivery === 'sent' && known.updatedAt === row.updated_at
      // The first full load re-authenticates every row, including ones shown from the cache.
      return !upToDate || this.#cursor === null
    })
    if (changed.length === 0) return

    const results = await Promise.all(changed.map((row) => this.#decode(aesKey, row)))
    if (this.#disposed) return

    const toCache: CachedMessage[] = []
    for (const { message, cached } of results) {
      this.#noteSeq(message.seq)
      const known = this.#messages.get(message.id)
      // Decryption is asynchronous and events can overtake each other, so an older version
      // of a message must never replace a newer one.
      if (known?.delivery === 'sent' && compareTimestamps(known.updatedAt, message.updatedAt) > 0) continue
      const pending = this.#pendingReactions.get(message.id)
      if (known && pending) {
        pending.latest = { reactions: message.reactions, updatedAt: message.updatedAt }
        this.#messages.set(message.id, { ...message, reactions: known.reactions })
      } else {
        this.#messages.set(message.id, message)
      }
      // For a deleted message this overwrites the plaintext stored on this device.
      if (cached) toCache.push(cached)
    }
    this.#publishMessages()
    await this.#writeCache(toCache)
  }

  async #decode(
    aesKey: CryptoKey,
    row: MessageRow,
  ): Promise<{ message: ChatMessage; cached: CachedMessage | null }> {
    let content: MessageContent
    let cached: CachedMessage | null = null
    try {
      cached = await decryptRow(aesKey, row)
      content = bodyOf(cached.payload)
    } catch (error) {
      // Shown in place, never dropped: a hidden failure would hide tampering.
      const unsupported = error instanceof CryptoSecurityError && error.code === 'UNSUPPORTED_PAYLOAD'
      content = { type: unsupported ? 'unsupported' : 'unverified' }
    }
    return {
      cached,
      message: {
        id: row.id,
        mine: row.sender_id === this.#device.userId,
        seq: row.seq_num,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        content,
        isEdited: row.is_edited,
        reactions: summarizeReactions(row.reactions, this.#device.userId),
        delivery: 'sent',
      },
    }
  }

  // --- local cache: a convenience, so a full or blocked disk must not break the chat ---

  #fromCache(cached: CachedMessage): ChatMessage {
    return {
      id: cached.id,
      mine: cached.senderId === this.#device.userId,
      seq: cached.seqNum,
      createdAt: cached.createdAt,
      updatedAt: cached.updatedAt,
      content: bodyOf(cached.payload),
      isEdited: cached.isEdited,
      reactions: summarizeReactions(cached.reactions, this.#device.userId),
      delivery: 'sent',
    }
  }

  async #readCache(): Promise<CachedMessage[]> {
    try {
      return await getCachedMessages(this.chatId)
    } catch (error) {
      console.warn('Could not read cached messages on this device.', error)
      return []
    }
  }

  async #writeCache(messages: readonly CachedMessage[]): Promise<void> {
    if (messages.length === 0) return
    try {
      await cacheMessages(messages)
    } catch (error) {
      console.warn('Could not cache messages on this device.', error)
    }
  }

  // --- sending -----------------------------------------------------------------

  #noteSeq(seq: number): void {
    if (seq > this.#maxSeq && seq < MAX_TRUSTED_SEQ) this.#maxSeq = seq
  }

  /** False before the key is verified and history is loaded, and after the chat has ended. */
  #canWrite(): boolean {
    const { status, security, historyLoaded } = this.getSnapshot()
    // History has to be loaded first, because it determines the next sequence number.
    return status === 'active' && security.phase === 'verified' && historyLoaded
  }

  sendText(text: string, replyToId: string | null = null): boolean {
    const clean = text.trim()
    if (!clean || clean.length > MAX_MESSAGE_LENGTH) return false
    this.#typingSentAt = 0
    return this.send({ type: 'text', text: clean, replyToId })
  }

  /** Returns false when the message cannot be sent in the current state. */
  send(body: MessageBody): boolean {
    if (!this.#canWrite() || bodyContainsLink(body)) return false
    const now = new Date().toISOString()
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      mine: true,
      // One more than the highest number from EITHER side, so a reply always sorts after
      // the message it answers even though seq_num is the primary sort key.
      seq: ++this.#maxSeq,
      createdAt: now,
      updatedAt: now,
      content: body,
      isEdited: false,
      reactions: [],
      delivery: 'sending',
    }
    this.#messages.set(message.id, message)
    this.#publishMessages()
    this.#enqueueDelivery(message.id)
    return true
  }

  /** Locks in a pick. It cannot be changed afterwards. */
  answerIcebreaker(promptId: string, choiceIndex: number): boolean {
    const entry = this.getSnapshot().answers.get(promptId)
    if (!entry || entry.mine) return false
    return this.send({ type: 'icebreaker_answer', targetMsgId: promptId, choiceIndex })
  }

  /** The author of 2 Truths 1 Lie marks the lie by answering their own card straight away. */
  sendTwoTruths(prompt: Extract<MessageBody, { type: 'icebreaker_prompt' }>, lieIndex: number): boolean {
    if (!this.send(prompt)) return false
    const card = this.getSnapshot().messages.findLast(
      (message) => message.mine && message.content === prompt,
    )
    return card ? this.answerIcebreaker(card.id, lieIndex) : false
  }

  /** Resends under the same id, so a message that did arrive is never duplicated. */
  retry(messageId: string): void {
    const message = this.#messages.get(messageId)
    if (message?.delivery !== 'failed' || this.getSnapshot().status !== 'active') return
    this.#update(messageId, { delivery: 'sending' })
    this.#enqueueDelivery(messageId)
  }

  #enqueueDelivery(messageId: string): void {
    this.#sendQueue = this.#sendQueue
      .then(() => this.#deliver(messageId))
      .catch(() => this.#markFailed(messageId))
  }

  #update(messageId: string, patch: Partial<ChatMessage>): void {
    const message = this.#messages.get(messageId)
    if (!message) return
    this.#messages.set(messageId, { ...message, ...patch })
    this.#publishMessages()
  }

  /** The Realtime echo can confirm a message whose own HTTP response was lost. */
  #markFailed(messageId: string): void {
    if (this.#messages.get(messageId)?.delivery !== 'sent') {
      this.#update(messageId, { delivery: 'failed' })
    }
  }

  async #deliver(messageId: string): Promise<void> {
    for (let attempt = 0; attempt < SEND_ATTEMPTS; attempt++) {
      const message = this.#messages.get(messageId)
      const aesKey = this.#aesKey
      if (!message || !aesKey || message.delivery === 'sent' || !isBody(message.content)) return

      const payload: MessagePayload = {
        ...message.content,
        v: 1,
        seq: message.seq,
        ts: Date.parse(message.createdAt),
      }
      const encrypted = await encryptMessagePayload(
        aesKey,
        {
          chatId: this.chatId,
          senderId: this.#device.userId,
          msgId: message.id,
          seqNum: message.seq,
        },
        payload,
      )
      const { data, error } = await getSupabase()
        .from('messages')
        .insert({
          id: message.id,
          chat_id: this.chatId,
          sender_id: this.#device.userId,
          seq_num: message.seq,
          ...encrypted,
        })
        .select('created_at, updated_at')
        .single()

      if (data) {
        // The Realtime echo may have been faster, and may already carry a reaction.
        if (this.#messages.get(messageId)?.delivery === 'sent') return
        this.#update(messageId, {
          delivery: 'sent',
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        })
        await this.#writeCache([
          {
            id: message.id,
            chatId: this.chatId,
            senderId: this.#device.userId,
            seqNum: message.seq,
            payload,
            isEdited: false,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          },
        ])
        return
      }

      if (error.code !== UNIQUE_VIOLATION) {
        this.#markFailed(messageId)
        // Most likely the partner skipped a moment ago, so find out now.
        void this.refresh()
        return
      }

      // Either an earlier attempt did reach the server, which the refresh turns into
      // 'sent', or another tab used this sequence number, so take the next one.
      await this.refresh()
      if (this.#messages.get(messageId)?.delivery === 'sent') return
      this.#update(messageId, { seq: ++this.#maxSeq })
    }
    this.#markFailed(messageId)
  }

  // --- changing a sent message ---------------------------------------------------

  #ownSentMessage(messageId: string): ChatMessage {
    const message = this.#messages.get(messageId)
    if (!message?.mine || message.delivery !== 'sent') throw new Error('This message cannot be changed.')
    if (!this.#canWrite()) throw new Error('This chat has ended.')
    return message
  }

  /** Re-encrypts the text under a fresh random IV and the same AAD. Throws if it is not saved. */
  async editText(messageId: string, text: string): Promise<void> {
    const message = this.#ownSentMessage(messageId)
    const clean = text.trim()
    const aesKey = this.#aesKey
    if (message.content.type !== 'text' || !aesKey || !clean || clean.length > MAX_MESSAGE_LENGTH) {
      throw new Error('This message cannot be changed.')
    }
    if (clean === message.content.text) return
    if (containsLink(clean)) throw new Error('Links and email addresses are not allowed here.')
    const payload: MessagePayload = {
      ...message.content,
      text: clean,
      v: 1,
      seq: message.seq,
      ts: Date.parse(message.createdAt),
    }
    // encryptMessagePayload() draws a new IV on every call.
    const encrypted = await encryptMessagePayload(
      aesKey,
      { chatId: this.chatId, senderId: this.#device.userId, msgId: message.id, seqNum: message.seq },
      payload,
    )
    await this.#saveChange(messageId, {
      ...encrypted,
      is_edited: true,
      updated_at: new Date().toISOString(),
    })
  }

  /** Wipes the content on the server, here, and on the partner's device. Cannot be undone. */
  async deleteForBoth(messageId: string): Promise<void> {
    this.#ownSentMessage(messageId)
    await this.#saveChange(messageId, {
      is_deleted: true,
      iv: '',
      ciphertext: '',
      updated_at: new Date().toISOString(),
    })
  }

  async #saveChange(messageId: string, change: MessageUpdate): Promise<void> {
    const { data, error } = await getSupabase()
      .from('messages')
      .update(change)
      .eq('id', messageId)
      .select(MESSAGE_COLUMNS)
      .maybeSingle()
    throwOnError(error)
    if (!data) {
      // RLS hides the row from updates once the chat has ended, so find out now.
      void this.refresh()
      throw new Error('This chat has ended.')
    }
    if (this.#aesKey) await this.#ingest(this.#aesKey, [data])
  }

  /** Shows the tap at once, then settles on what the server stored. Throws if it was not saved. */
  toggleReaction(messageId: string, emoji: ReactionEmoji): Promise<void> {
    const message = this.#messages.get(messageId)
    if (!message || message.delivery !== 'sent' || !isBody(message.content) || !this.#canWrite()) {
      return Promise.resolve()
    }
    const pending = this.#pendingReactions.get(messageId) ?? { taps: 0, latest: null }
    pending.taps += 1
    this.#pendingReactions.set(messageId, pending)
    this.#update(messageId, { reactions: toggleOwnReaction(message.reactions, emoji) })

    // In order, so that two quick taps on the same emoji cancel out.
    const saved = this.#reactionQueue.then(() => this.#saveReaction(messageId, emoji))
    this.#reactionQueue = saved.catch(() => undefined)
    return saved
  }

  async #saveReaction(messageId: string, emoji: ReactionEmoji): Promise<void> {
    const { data, error } = await getSupabase().rpc('toggle_message_reaction', {
      p_message_id: messageId,
      p_emoji: emoji,
    })
    const pending = this.#pendingReactions.get(messageId)
    const message = this.#messages.get(messageId)
    if (pending && message) {
      const result = data?.[0]
      if (result && (!pending.latest || compareTimestamps(result.updated_at, pending.latest.updatedAt) > 0)) {
        pending.latest = {
          reactions: summarizeReactions(result.reactions, this.#device.userId),
          updatedAt: result.updated_at,
        }
      }
      pending.taps -= 1
      if (pending.taps === 0) {
        this.#pendingReactions.delete(messageId)
        // updatedAt stays as it is, so the row that follows over Realtime is still processed.
        this.#update(messageId, {
          reactions: pending.latest?.reactions ?? toggleOwnReaction(message.reactions, emoji),
        })
      }
    }
    throwOnError(error)
  }

  // --- typing: broadcast only, never stored ----------------------------------------

  /** Call on every keystroke. Pass false when the draft is emptied. */
  setTyping(typing: boolean): void {
    const now = Date.now()
    if (!this.#canWrite()) return
    if (typing ? now - this.#typingSentAt < TYPING_INTERVAL_MS : this.#typingSentAt === 0) return
    this.#typingSentAt = typing ? now : 0
    this.#feed?.broadcast('typing', { from: this.#device.userId, typing })
  }

  #receiveTyping(payload: unknown): void {
    if (typeof payload !== 'object' || payload === null) return
    // The topic is shared with this user's other tabs too.
    if (!('from' in payload) || payload.from !== this.getSnapshot().partner?.id) return
    this.#setPartnerTyping('typing' in payload && payload.typing === true)
  }

  #setPartnerTyping(typing: boolean): void {
    clearTimeout(this.#typingTimer)
    if (typing) this.#typingTimer = setTimeout(() => this.#setPartnerTyping(false), TYPING_TIMEOUT_MS)
    if (this.getSnapshot().partnerTyping !== typing) this.#patch({ partnerTyping: typing })
  }

  // --- ending ------------------------------------------------------------------

  /** Ends the chat for both people. Throws, leaving it open, if the server is unreachable. */
  async skip(): Promise<void> {
    await skipCurrentChat(this.chatId, this.#device.userId)
    this.#patch({ status: 'ended', endedBy: 'me', endedAt: new Date().toISOString() })
    this.dispose()
  }
}
