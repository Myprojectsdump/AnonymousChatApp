/**
 * Friends, requests, blocks, who is online, and what is new in friend DMs.
 *
 * The database is the only source of truth. A Realtime event is treated as a hint that
 * something changed, after which the lists are read again, so a lost or reordered event can
 * never leave them wrong for long.
 */
import type { FriendshipRow, Gender, MessageRow } from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import {
  CHAT_COLUMNS,
  MESSAGE_COLUMNS,
  bodyOf,
  decryptRow,
  deriveKeyForChat,
  type ChatState,
} from './chatSession.ts'
import { describeContent } from './messageText.ts'
import { openRealtimeFeed, type RealtimeFeed } from './realtime.ts'
import {
  GENDERS,
  MAX_RECENT_CHATS,
  READ_MARKERS_KEY,
  cacheMessages,
  compareTimestamps,
  getLatestCachedMessages,
  getReadMarker,
  getSavedHistory,
  saveHistory,
  setReadMarker,
  type CachedMessage,
  type DeviceSession,

  type RecentChat,
} from './storage.ts'
import { friendLog, type FriendStep } from './friendLog.ts'
import { notices } from './notices.ts'
import { Store } from './store.ts'
import { explainRpcError, getSupabase, supabaseRest } from './supabase.ts'

const PRESENCE_TOPIC = 'amaze:presence'
const SYNC_CURSOR_KEY = `${STORAGE_NAMESPACE}:dm-synced-until`
const REFRESH_MS = 60_000
const PAGE_SIZE = 500
/** Same reason as in ChatSession: a late commit can be slightly older than rows already read. */
const CURSOR_OVERLAP_MS = 60_000
/** A Realtime `in` filter accepts this many values. DMs beyond it are still caught by refresh(). */
const MAX_LIVE_CHATS = 100
/** Enough for a preview and for a badge that says 99+. */
const THREAD_SCAN = 150
/** A dropped connection comes back within seconds and should not make the dot blink. */
const OFFLINE_GRACE_MS = 6_000

const FRIENDSHIP_COLUMNS =
  'id, requester_id, addressee_id, origin_chat_id, status, dm_chat_id, streak_count, last_streak_day, created_at, updated_at'

export type Person = { id: string; alias: string; username: string; avatarSeed: string; lastSeenAt: string }

/** What someone who has shared a chat with a person may see about them. */
export type PublicProfile = {
  alias: string
  username: string
  avatarSeed: string
  gender: Gender
  /** Null when they are hidden: by this user's own setting, or by theirs. */
  interests: string[] | null
  hidden: 'by_me' | 'by_them' | null
  karma: number
  joinedAt: string
}

/** The database decides what is in it. See get_profile() in supabase/migration.sql. */
export async function loadPublicProfile(userId: string): Promise<PublicProfile> {
  const { data, error } = await getSupabase().rpc('get_profile', { p_user_id: userId })
  if (error) throw new Error(explainRpcError(error))
  const row: Record<string, unknown> = typeof data === 'object' && data !== null ? { ...data } : {}
  const text = (key: string) => (typeof row[key] === 'string' ? row[key] : '')
  const gender = text('gender')
  const hidden = text('interests_hidden')
  return {
    alias: text('alias'),
    username: text('username'),
    avatarSeed: text('avatar_seed'),
    gender: GENDERS.find((item) => item === gender) ?? 'unspecified',
    interests: Array.isArray(row.interests) ? row.interests.filter((tag) => typeof tag === 'string') : null,
    hidden: hidden === 'by_me' || hidden === 'by_them' ? hidden : null,
    karma: typeof row.karma_score === 'number' ? row.karma_score : 0,
    joinedAt: text('created_at'),
  }
}

export type FriendLink = {
  id: string
  person: Person
  /**
   * incoming / outgoing   a request that is waiting for an answer
   * friends               dmChatId is the permanent chat
   * refused               they declined, so this user cannot ask again
   * blocked               by this user. Being blocked is never visible.
   * none                  canceled, removed, or declined by this user: asking is possible
   */
  status: 'incoming' | 'outgoing' | 'friends' | 'refused' | 'blocked' | 'none'
  /** The last thing that happened. Null after a block. */
  step: FriendStep | null
  dmChatId: string | null
  /** Where they met. */
  originChatId: string
  /** Days in a row with a message. 0 once a day has been missed. */
  streak: number
  changedAt: string
}

export type Thread = { preview: string | null; lastAt: string | null; unread: number }

export type SocialState = {
  loaded: boolean
  problem: string | null
  /** By the other person's user id. */
  links: ReadonlyMap<string, FriendLink>
  /** By DM chat id. */
  threads: ReadonlyMap<string, Thread>
  online: ReadonlySet<string>
  recent: readonly RecentChat[]
}

export type SocialEvents = {
  /** Someone else accepted this user's request. */
  onAccepted: (link: FriendLink) => void
  onRequest: (link: FriendLink) => void
  /** A new message from a friend. */
  onMessage: (link: FriendLink, preview: string, onScreen: boolean) => void
}

// -----------------------------------------------------------------------------
// Lists derived from the state
// -----------------------------------------------------------------------------

export function listFriends({ links, threads }: SocialState): FriendLink[] {
  const activity = (link: FriendLink) =>
    Date.parse((link.dmChatId && threads.get(link.dmChatId)?.lastAt) || link.changedAt)
  return [...links.values()]
    .filter((link) => link.status === 'friends')
    .sort((a, b) => activity(b) - activity(a))
}

export function listRequests({ links }: SocialState, status: 'incoming' | 'outgoing'): FriendLink[] {
  return [...links.values()]
    .filter((link) => link.status === status)
    .sort((a, b) => Date.parse(b.changedAt) - Date.parse(a.changedAt))
}

/** For the badge on the drawer button: unread messages of friends. Requests belong to the bell. */
export function countAttention(state: SocialState): number {
  let count = 0
  for (const link of state.links.values()) {
    if (link.status === 'friends' && link.dmChatId) count += state.threads.get(link.dmChatId)?.unread ?? 0
  }
  return count
}

function currentStreak({ streak_count: count, last_streak_day: day }: FriendshipRow): number {
  if (!day) return 0
  const daysAgo = Math.floor(Date.now() / 86_400_000) - Math.floor(Date.parse(day) / 86_400_000)
  return daysAgo <= 1 ? count : 0
}

function describeStatus(row: FriendshipRow, userId: string): FriendLink['status'] {
  const asked = row.requester_id === userId
  switch (row.status) {
    case 'accepted':
      return 'friends'
    case 'pending':
      return asked ? 'outgoing' : 'incoming'
    case 'declined':
      return asked ? 'refused' : 'none'
    case 'blocked':
      return 'blocked'
    case 'canceled':
      return 'none'
  }
}

function describeStep(row: FriendshipRow, userId: string): FriendStep | null {
  const asked = row.requester_id === userId
  switch (row.status) {
    case 'accepted':
      return 'friends'
    case 'pending':
      return asked ? 'sent' : 'received'
    case 'declined':
      return asked ? 'refused' : 'declined'
    case 'canceled':
      return asked ? 'withdrawn' : 'taken_back'
    case 'blocked':
      return null
  }
}

// -----------------------------------------------------------------------------
// Actions that need no state
// -----------------------------------------------------------------------------

const MIN_MESSAGES = 4
const MIN_DURATION_MS = 60_000

/** The same rule as give_chat_karma() in supabase/migration.sql. */
export function deservesKarma({ createdAt, endedAt, messages }: ChatState): boolean {
  if (messages.length >= MIN_MESSAGES) return true
  return (
    createdAt !== null && endedAt !== null && Date.parse(endedAt) - Date.parse(createdAt) >= MIN_DURATION_MS
  )
}

export async function hasGivenKarma(chatId: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('chat_karma_votes')
    .select('chat_id')
    .eq('chat_id', chatId)
    .limit(1)
  if (error) throw new Error(explainRpcError(error))
  return data.length > 0
}

export async function giveKarma(chatId: string): Promise<void> {
  const { error } = await getSupabase().rpc('give_chat_karma', { p_chat_id: chatId })
  if (error) throw new Error(explainRpcError(error))
}

/** Sends ids and the chosen reason. Message text never leaves the encryption. */
export async function reportPerson(report: {
  reporterId: string
  reportedId: string
  chatId: string
  reason: string
}): Promise<void> {
  const { error } = await getSupabase().from('reports').insert({
    reporter_id: report.reporterId,
    reported_id: report.reportedId,
    chat_id: report.chatId,
    reason: report.reason,
  })
  if (error) throw new Error(explainRpcError(error))
}

// -----------------------------------------------------------------------------
// Store
// -----------------------------------------------------------------------------

export class SocialStore extends Store<SocialState> {
  readonly #device: DeviceSession
  readonly #events: SocialEvents
  readonly #keys = new Map<string, Promise<CryptoKey | null>>()
  #friendsFeed: RealtimeFeed | null = null
  #messagesFeed: RealtimeFeed | null = null
  #presenceFeed: RealtimeFeed | null = null
  /** The DM ids the messages feed was opened for. */
  #followed = ''
  #openChatId: string | null = null
  #accessToken: string | null = null
  #unsubscribeAuth: () => void = () => undefined
  #ticker: ReturnType<typeof setInterval> | undefined
  #refreshing: Promise<void> | null = null
  #refreshAgain = false
  #present = new Set<string>()
  #presenceUp = false
  #graceTimer: ReturnType<typeof setTimeout> | undefined
  #stopped = false

  constructor(device: DeviceSession, events: SocialEvents) {
    super({
      loaded: false,
      problem: null,
      links: new Map(),
      threads: new Map(),
      online: new Set(),
      recent: getSavedHistory(),
    })
    this.#device = device
    this.#events = events
  }

  #patch(patch: Partial<SocialState>): void {
    if (!this.#stopped) this.setState({ ...this.getSnapshot(), ...patch })
  }

  // --- lifecycle ----------------------------------------------------------------

  start(): void {
    const { userId } = this.#device
    this.#friendsFeed = openRealtimeFeed({
      name: 'friends',
      bind: (channel) => {
        for (const column of ['requester_id', 'addressee_id'] as const) {
          for (const event of ['INSERT', 'UPDATE'] as const) {
            channel.on<FriendshipRow>(
              'postgres_changes',
              // The union of events has no single matching overload in the library's types.
              { event: event as 'INSERT', schema: 'public', table: 'friendships', filter: `${column}=eq.${userId}` },
              () => void this.refresh(),
            )
          }
        }
      },
      onReady: () => void this.refresh(),
    })
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
      this.#accessToken = session?.access_token ?? null
    })
    this.#unsubscribeAuth = () => data.subscription.unsubscribe()
    this.#ticker = setInterval(() => {
      if (document.visibilityState === 'visible') void this.refresh()
    }, REFRESH_MS)
    document.addEventListener('visibilitychange', this.#onVisibility)
    window.addEventListener('online', this.#onOnline)
    window.addEventListener('storage', this.#onStorage)
    void this.refresh()
    void this.refreshRecent()
  }

  /** Stops listening. Going offline never changes a chat. */
  stop(): void {
    this.#stopped = true
    clearInterval(this.#ticker)
    clearTimeout(this.#graceTimer)
    document.removeEventListener('visibilitychange', this.#onVisibility)
    window.removeEventListener('online', this.#onOnline)
    window.removeEventListener('storage', this.#onStorage)
    this.#unsubscribeAuth()
    this.#friendsFeed?.close()
    this.#messagesFeed?.close()
    this.#presenceFeed?.close()
  }

  readonly #onOnline = (): void => void this.refresh()

  readonly #onVisibility = (): void => {
    if (document.visibilityState === 'visible') void this.refresh()
    else this.#recordLastSeen()
  }

  /** Another tab has read something. */
  readonly #onStorage = (event: StorageEvent): void => {
    if (event.key === READ_MARKERS_KEY) void this.#updateThreads([...this.getSnapshot().threads.keys()])
  }

  /** "Last seen" for friends. A keepalive request, because the page may be closing. */
  #recordLastSeen(): void {
    if (!this.#accessToken || !this.#presenceFeed) return
    void fetch(`${supabaseRest.url}/users?id=eq.${this.#device.userId}`, {
      method: 'PATCH',
      keepalive: true,
      headers: {
        apikey: supabaseRest.apiKey,
        Authorization: `Bearer ${this.#accessToken}`,
        'Content-Type': 'application/json',
      },
      // The database replaces this with its own clock.
      body: JSON.stringify({ last_seen_at: new Date().toISOString() }),
    }).catch(() => undefined)
  }

  // --- friends and requests -------------------------------------------------------

  /** Reads the lists again. Overlapping calls collapse into one extra run. */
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
    } while (this.#refreshAgain && !this.#stopped)
  }

  async #refreshOnce(): Promise<void> {
    const { userId } = this.#device
    const supabase = getSupabase()
    const { data: rows, error } = await supabase
      .from('friendships')
      .select(FRIENDSHIP_COLUMNS)
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .order('updated_at', { ascending: false })
      .limit(PAGE_SIZE)
    if (error) throw new Error(explainRpcError(error))

    const people = await this.#loadPeople(
      rows.map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id)),
    )
    if (this.#stopped) return

    const links = new Map<string, FriendLink>()
    for (const row of rows) {
      const person = people.get(row.requester_id === userId ? row.addressee_id : row.requester_id)
      if (!person) continue
      links.set(person.id, {
        id: row.id,
        person,
        status: describeStatus(row, userId),
        step: describeStep(row, userId),
        dmChatId: row.status === 'accepted' ? row.dm_chat_id : null,
        originChatId: row.origin_chat_id ?? row.dm_chat_id ?? '',
        streak: currentStreak(row),
        changedAt: row.updated_at,
      })
    }
    const before = this.getSnapshot()
    this.#patch({ links, loaded: true })
    notices.track(links)
    friendLog.track(links)
    if (before.loaded) this.#announce(before.links, links)

    const dmChatIds = [...links.values()].flatMap((link) => link.dmChatId ?? [])
    this.#follow(dmChatIds)
    await this.#updateThreads(dmChatIds)
    await this.#syncMessages(dmChatIds)
  }

  #announce(before: SocialState['links'], after: SocialState['links']): void {
    for (const [userId, link] of after) {
      const previous = before.get(userId)
      if (link.status === previous?.status) continue
      if (link.status === 'incoming') this.#events.onRequest(link)
      // Accepting a request oneself goes from incoming to friends.
      if (link.status === 'friends' && previous?.status === 'outgoing') this.#events.onAccepted(link)
    }
  }

  async #loadPeople(ids: readonly string[]): Promise<Map<string, Person>> {
    if (ids.length === 0) return new Map()
    const { data, error } = await getSupabase()
      .from('users')
      .select('id, alias, username, avatar_seed, last_seen_at')
      .in('id', [...new Set(ids)])
    if (error) throw new Error(explainRpcError(error))
    return new Map(
      data.map((user) => [
        user.id,
        {
          id: user.id,
          alias: user.alias,
          username: user.username,
          avatarSeed: user.avatar_seed,
          lastSeenAt: user.last_seen_at,
        },
      ]),
    )
  }

  /** The current relation to someone, or null when there has never been one. */
  linkTo(userId: string | undefined): FriendLink | null {
    return (userId && this.getSnapshot().links.get(userId)) || null
  }

  async #act(request: PromiseLike<{ error: { message: string; code: string } | null }>): Promise<void> {
    const { error } = await request
    // Also after a refusal, which usually means that the other person was faster.
    await this.refresh()
    if (error) throw new Error(explainRpcError(error))
  }

  /** Returns true if this made them friends, because the other person had already asked. */
  async sendRequest(chatId: string): Promise<boolean> {
    const { data, error } = await getSupabase().rpc('send_friend_request', { p_chat_id: chatId })
    await this.refresh()
    if (error) throw new Error(explainRpcError(error))
    return data[0]?.status === 'accepted'
  }

  /** Returns the id of the chat that is now permanent. */
  async accept(linkId: string): Promise<string> {
    const { data, error } = await getSupabase().rpc('accept_friend_request', { p_friendship_id: linkId })
    await this.refresh()
    if (error) throw new Error(explainRpcError(error))
    return data
  }

  decline(linkId: string): Promise<void> {
    return this.#act(getSupabase().rpc('decline_friend_request', { p_friendship_id: linkId }))
  }

  cancel(linkId: string): Promise<void> {
    return this.#act(getSupabase().rpc('cancel_friend_request', { p_friendship_id: linkId }))
  }

  removeFriend(linkId: string): Promise<void> {
    return this.#act(getSupabase().rpc('remove_friend', { p_friendship_id: linkId }))
  }

  async block(userId: string, chatId: string): Promise<void> {
    await this.#act(
      getSupabase().rpc('block_user_and_end_chat', { p_target_user_id: userId, p_chat_id: chatId }),
    )
    await this.refreshRecent()
  }

  // --- direct messages --------------------------------------------------------------

  /** Listens to the given DMs. Reopens the feed only when the list has changed. */
  #follow(chatIds: readonly string[]): void {
    const followed = [...chatIds].sort().slice(0, MAX_LIVE_CHATS)
    if (followed.join() !== this.#followed) {
      this.#followed = followed.join()
      this.#messagesFeed?.close()
      this.#messagesFeed = null
      if (followed.length > 0) this.#openMessagesFeed(followed)
    }
    // Only people with friends appear in presence at all.
    if (followed.length > 0) this.#presenceFeed ??= this.#openPresence()
  }

  #openMessagesFeed(chatIds: readonly string[]): void {
    const inChats = `in.(${chatIds.join(',')})`
    this.#messagesFeed = openRealtimeFeed({
      name: 'dms',
      bind: (channel) => {
        channel
          .on<MessageRow>(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=${inChats}` },
            ({ new: row }) => void this.#receive(row, true),
          )
          .on<MessageRow>(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=${inChats}` },
            ({ new: row }) => void this.#receive(row, false),
          )
          // Being removed or blocked is only visible here: the DM ends.
          .on<{ status: string }>(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'chats', filter: `id=${inChats}` },
            ({ new: chat }) => {
              if (chat.status === 'ended') void this.refresh()
            },
          )
      },
      onReady: () => void this.refresh(),
    })
  }

  async #receive(row: MessageRow, isNew: boolean): Promise<void> {
    if (typeof row.ciphertext !== 'string') {
      await this.refresh() // Too large for a Realtime event.
      return
    }
    const [message] = await this.#store([row])
    if (!isNew || row.sender_id === this.#device.userId) return
    const link = [...this.getSnapshot().links.values()].find((item) => item.dmChatId === row.chat_id)
    if (!link) return
    const payload = message?.payload
    const preview = !payload
      ? 'New message'
      : payload.type === 'icebreaker_answer'
        ? 'Made a pick in your game'
        : describeContent(bodyOf(payload))
    this.#events.onMessage(link, preview, this.#isOnScreen(row.chat_id))
  }

  /** Fetches what arrived while this device was away, so that previews and badges are right. */
  async #syncMessages(chatIds: readonly string[]): Promise<void> {
    if (chatIds.length === 0) return
    const cursor = localStorage.getItem(SYNC_CURSOR_KEY)
    const since = cursor ? new Date(Date.parse(cursor) - CURSOR_OVERLAP_MS).toISOString() : null
    let newest = cursor
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = getSupabase().from('messages').select(MESSAGE_COLUMNS).in('chat_id', [...chatIds])
      if (since) query = query.gte('updated_at', since)
      const { data, error } = await query
        // Without a cursor only the latest page is needed. The full history loads in the chat.
        .order('updated_at', { ascending: since !== null })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      if (error) throw new Error(explainRpcError(error))
      await this.#store(data)
      for (const row of data) {
        if (!newest || compareTimestamps(row.updated_at, newest) > 0) newest = row.updated_at
      }
      if (data.length < PAGE_SIZE || !since || this.#stopped) break
    }
    if (newest && !this.#stopped) localStorage.setItem(SYNC_CURSOR_KEY, newest)
  }

  /** Decrypts rows into the local cache and updates the affected previews. */
  async #store(rows: readonly MessageRow[]): Promise<readonly CachedMessage[]> {
    const decrypted = await Promise.all(
      rows.map(async (row): Promise<CachedMessage | null> => {
        const aesKey = await this.#keyFor(row.chat_id)
        // A row that cannot be verified is explained inside the chat, where it belongs.
        return aesKey ? decryptRow(aesKey, row).catch(() => null) : null
      }),
    )
    const messages = decrypted.filter((message) => message !== null)
    if (this.#stopped || messages.length === 0) return []
    await cacheMessages(messages)
    await this.#updateThreads([...new Set(messages.map((message) => message.chatId))])
    return messages
  }

  #keyFor(chatId: string): Promise<CryptoKey | null> {
    const known = this.#keys.get(chatId)
    if (known) return known
    const key = this.#deriveKey(chatId).catch(() => {
      this.#keys.delete(chatId) // Perhaps only offline, so try again next time.
      return null
    })
    this.#keys.set(chatId, key)
    return key
  }

  async #deriveKey(chatId: string): Promise<CryptoKey> {
    const supabase = getSupabase()
    const { data: chat, error } = await supabase.from('chats').select(CHAT_COLUMNS).eq('id', chatId).single()
    if (error) throw new Error(explainRpcError(error))
    const partnerId = chat.user_a === this.#device.userId ? chat.user_b : chat.user_a
    const partner = await supabase
      .from('users')
      .select('id, alias, username, avatar_seed, identity_pubkey_jwk')
      .eq('id', partnerId)
      .single()
    if (partner.error) throw new Error(explainRpcError(partner.error))
    return deriveKeyForChat(chat, partner.data, this.#device)
  }

  async #updateThreads(chatIds: readonly string[]): Promise<void> {
    const entries = await Promise.all(
      chatIds.map(async (chatId) => [chatId, await this.#readThread(chatId)] as const),
    )
    const active = new Set([...this.getSnapshot().links.values()].flatMap((link) => link.dmChatId ?? []))
    const threads = new Map([...this.getSnapshot().threads, ...entries].filter(([id]) => active.has(id)))
    this.#patch({ threads })
  }

  async #readThread(chatId: string): Promise<Thread> {
    const messages = await getLatestCachedMessages(chatId, THREAD_SCAN).catch(() => [])
    // An icebreaker answer belongs to its card and is not a message of its own.
    const visible = messages.filter((message) => message.payload?.type !== 'icebreaker_answer')
    const last = visible[0]
    const readUntil = getReadMarker(chatId)
    const unread = visible.filter(
      (message) =>
        message.payload &&
        message.senderId !== this.#device.userId &&
        (!readUntil || compareTimestamps(message.createdAt, readUntil) > 0),
    ).length
    if (!last) return { preview: null, lastAt: null, unread }
    const text = describeContent(bodyOf(last.payload))
    return {
      preview: last.senderId === this.#device.userId ? `You: ${text}` : text,
      lastAt: last.createdAt,
      unread,
    }
  }

  // --- reading ----------------------------------------------------------------------

  #isOnScreen(chatId: string): boolean {
    return this.#openChatId === chatId && document.visibilityState === 'visible'
  }

  /** The chat in front of the user, which needs no notification. */
  setOpenChat(chatId: string | null): void {
    this.#openChatId = chatId
  }

  markRead(chatId: string, at: string): void {
    if (setReadMarker(chatId, at) && this.getSnapshot().threads.has(chatId)) {
      void this.#updateThreads([chatId])
    }
  }

  // --- presence ----------------------------------------------------------------------

  #openPresence(): RealtimeFeed {
    return openRealtimeFeed({
      name: PRESENCE_TOPIC,
      shared: true,
      config: { presence: { key: this.#device.userId } },
      bind: (channel) => {
        channel.on('presence', { event: 'sync' }, () => {
          this.#applyPresence(new Set(Object.keys(channel.presenceState())))
        })
      },
      // Nothing but the id. Everything else about a person stays behind row-level security.
      onSubscribed: (channel) => void channel.track({}),
      onReady: () => undefined,
      onHealth: (health) => {
        this.#presenceUp = health === 'live'
        if (health === 'down') this.#applyPresence(new Set())
      },
    })
  }

  #applyPresence(present: Set<string>): void {
    this.#present = present
    clearTimeout(this.#graceTimer)
    const { online } = this.getSnapshot()
    const leaving = [...online].filter((id) => !present.has(id))
    const next = new Set([...present, ...leaving])
    if (next.size !== online.size) this.#patch({ online: next })
    if (leaving.length > 0) this.#graceTimer = setTimeout(() => this.#confirmOffline(), OFFLINE_GRACE_MS)
  }

  #confirmOffline(): void {
    const { online, links } = this.getSnapshot()
    const now = new Date().toISOString()
    // Seen leaving just now, which is more recent than what the last refresh returned.
    const updated = new Map(links)
    for (const id of online) {
      const link = updated.get(id)
      // If this device itself lost the connection, nobody was seen leaving.
      if (link && this.#presenceUp && !this.#present.has(id)) {
        updated.set(id, { ...link, person: { ...link.person, lastSeenAt: now } })
      }
    }
    this.#patch({ online: new Set(this.#present), links: updated })
  }

  // --- history -------------------------------------------------------------------------

  /** The last ended random chats, without people this user has blocked. */
  async refreshRecent(): Promise<void> {
    const { userId } = this.#device
    const { data: chats, error } = await getSupabase()
      .from('chats')
      .select(CHAT_COLUMNS)
      .eq('status', 'ended')
      .eq('chat_type', 'random')
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      .order('ended_at', { ascending: false })
      // More than are shown, because of blocked people and people met more than once.
      .limit(MAX_RECENT_CHATS * 5)
    if (error) return // Offline: the saved list stays on screen.
    const partnerOf = (chat: (typeof chats)[number]) => (chat.user_a === userId ? chat.user_b : chat.user_a)
    const people = await this.#loadPeople(chats.map(partnerOf)).catch(() => null)
    if (!people || this.#stopped) return
    const seen = new Set<string>()
    const recent = chats
      .flatMap((chat): RecentChat[] => {
        const person = people.get(partnerOf(chat))
        if (!person || this.linkTo(person.id)?.status === 'blocked' || seen.has(person.id)) return []
        seen.add(person.id)
        return [
          {
            chatId: chat.id,
            person: { id: person.id, alias: person.alias, avatarSeed: person.avatarSeed },
            endedAt: chat.ended_at ?? chat.last_message_at,
            endedByMe: chat.ended_by === userId,
            sharedInterests: chat.shared_interests,
          },
        ]
      })
      .slice(0, MAX_RECENT_CHATS)
    saveHistory(recent)
    this.#patch({ recent })
  }
}
