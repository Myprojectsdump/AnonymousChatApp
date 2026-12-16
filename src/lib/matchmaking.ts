/**
 * Finds a stranger, and keeps this user in the queue until someone is found.
 *
 * Rules this engine guarantees:
 *   - One pending ECDH key per search. It is created only if none exists and is never
 *     replaced while waiting, because someone may be matching with it right now.
 *   - The Realtime subscription is open before the first RPC call.
 *   - Queue operations run one at a time, so "cancel" can never overtake a search request
 *     that is still in flight.
 */
import type { ChatRow, Gender, SeekingGender, TrendingInterest } from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import { TONIGHT_TAG } from './dailyPrompts.ts'
import { claimSessionKey, findActiveRandomChat } from './chatSession.ts'
import {
  MissingKeyError,
  createSignedQueueKeyPair,
  getPendingQueueKeyPair,
  promotePendingKeyPairToChat,
  type SignedEcdhPublicKey,
} from './crypto.ts'
import { openRealtimeFeed, type RealtimeFeed } from './realtime.ts'
import { Store } from './store.ts'
import { explainSupabaseError, getSupabase, supabaseRest } from './supabase.ts'

const GLOBAL_FALLBACK_MS = 8_000
/**
 * When many people press the button in the same instant, some see each other too late and all of
 * them end up waiting. One early look, at a random moment, pairs them right away.
 */
const QUICK_CHECK_MS = 1_200
const QUICK_CHECK_SPREAD_MS = 1_800
/** Well inside the database's 3-minute window, even when a hidden tab slows timers to 1 per minute. */
const CHECK_IN_MS = 30_000
const RETRY_AFTER_ERROR_MS = 5_000
const EDIT_DEBOUNCE_MS = 400
/** Two people who call in the same instant can both end up waiting. Jitter breaks the tie. */
const MAX_JITTER_MS = 750

export type SearchPreferences = {
  gender: Gender
  seeking: SeekingGender
  region: string
  interests: string[]
}

export type MatchmakingState =
  | { phase: 'idle' }
  | {
      phase: 'searching'
      startedAt: number
      /** True once the search no longer requires a shared interest. */
      expanded: boolean
      /** True while the last request failed. Retries continue by themselves. */
      offline: boolean
    }
  | { phase: 'failed'; message: string; code: string | null }

type SearchRun = {
  preferences: SearchPreferences
  startedAt: number
  expanded: boolean
  /** The early second look has been scheduled. */
  quickChecked: boolean
  feed: RealtimeFeed | null
  /** Set once the subscription is open. No RPC is made before that. */
  subscribed: boolean
  timer: ReturnType<typeof setTimeout> | undefined
  editTimer: ReturnType<typeof setTimeout> | undefined
}

/** Reuses the pending key. The lock stops two tabs from each creating one and losing the first. */
function getOrCreateQueueKeyPair(userId: string): Promise<SignedEcdhPublicKey> {
  const getOrCreate = async () =>
    (await getPendingQueueKeyPair(userId)) ?? (await createSignedQueueKeyPair(userId))
  return 'locks' in navigator
    ? navigator.locks.request(`${STORAGE_NAMESPACE}:queue-key`, getOrCreate)
    : getOrCreate()
}

/** Errors that will not fix themselves, such as a missing function. Everything else is retried. */
function isPermanentError(code: string): boolean {
  return /^(PGRST2|22|23|28|42|P0|AC)/.test(code)
}

export class MatchmakingEngine extends Store<MatchmakingState> {
  readonly #userId: string
  readonly #onMatch: (chatId: string) => void
  #run: SearchRun | null = null
  #accessToken: string | null = null
  #operations: Promise<unknown> = Promise.resolve()

  constructor(userId: string, onMatch: (chatId: string) => void) {
    super({ phase: 'idle' })
    this.#userId = userId
    this.#onMatch = onMatch
    // pagehide handlers cannot wait for a promise, so keep the current token at hand.
    // This listener also fires once with the existing session.
    getSupabase().auth.onAuthStateChange((_event, session) => {
      this.#accessToken = session?.access_token ?? null
    })
  }

  /** Runs queue operations strictly one after another. */
  #exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#operations.then(operation)
    this.#operations = result.catch(() => undefined)
    return result
  }

  // --- public API ---------------------------------------------------------------

  start(preferences: SearchPreferences): void {
    if (this.#run) return
    const run: SearchRun = {
      preferences,
      startedAt: Date.now(),
      expanded: false,
      quickChecked: false,
      feed: null,
      subscribed: false,
      timer: undefined,
      editTimer: undefined,
    }
    this.#run = run
    this.#publish(run, false)
    window.addEventListener('pagehide', this.#onPageHide)
    window.addEventListener('pageshow', this.#onPageShow)
    window.addEventListener('online', this.#onWake)
    document.addEventListener('visibilitychange', this.#onWake)
    void this.#begin(run)
  }

  /**
   * Applies new filters while waiting. The queue row is updated in place, so joined_at and
   * the pending key stay the same. Then a new attempt looks for people who now fit.
   */
  updateQueuePreferences(preferences: SearchPreferences): void {
    const run = this.#run
    if (!run) return
    run.preferences = preferences
    clearTimeout(run.editTimer)
    run.editTimer = setTimeout(() => void this.#applyEdit(run), EDIT_DEBOUNCE_MS)
  }

  async #applyEdit(run: SearchRun): Promise<void> {
    await this.#exclusive(async () => {
      if (this.#run !== run || !run.subscribed) return
      const { gender, seeking, region, interests } = run.preferences
      // An error needs no handling here: the attempt below sends the same values.
      await getSupabase()
        .from('match_queue')
        .update({ gender, seeking_gender: seeking, region, interests })
        .eq('user_id', this.#userId)
    })
    await this.#attempt(run)
  }

  /** Cancels the search. If a match was made at that very moment, it is still delivered. */
  async leaveQueue(): Promise<void> {
    const wasSearching = this.#run !== null
    this.#stop()
    this.setState({ phase: 'idle' })
    if (!wasSearching) return
    await this.#exclusive(async () => {
      const { data, error } = await getSupabase()
        .from('match_queue')
        .delete()
        .eq('user_id', this.#userId)
        .select('user_id')
      // No row to delete can mean that someone has just matched with us. They are waiting
      // in that chat, so join it. After an error, the row goes stale within 3 minutes.
      if (!error && data.length === 0) {
        const chat = await findActiveRandomChat(this.#userId).catch(() => null)
        if (chat) await this.#enter(chat)
      }
    })
  }

  // --- search loop --------------------------------------------------------------

  async #begin(run: SearchRun): Promise<void> {
    run.feed = openRealtimeFeed({
      name: 'match',
      bind: (channel) => {
        // The waiting user becomes user_b. user_a covers a second tab of the same user.
        for (const column of ['user_b', 'user_a'] as const) {
          channel.on<ChatRow>(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'chats',
              filter: `${column}=eq.${this.#userId}`,
            },
            ({ new: chat }) => {
              if (this.#run === run && chat.status === 'active' && chat.chat_type === 'random') {
                void this.#enter(chat)
              }
            },
          )
        }
      },
      onReady: () => void this.#checkForMissedMatch(run),
    })
    await run.feed.joined
    run.subscribed = true
    await this.#attempt(run)
  }

  #attempt(run: SearchRun): Promise<void> {
    return this.#exclusive(async () => {
      if (this.#run !== run || !run.subscribed) return
      clearTimeout(run.timer)

      let ecdh: SignedEcdhPublicKey
      try {
        ecdh = await getOrCreateQueueKeyPair(this.#userId)
      } catch (error) {
        this.#fail(error instanceof Error ? error.message : String(error))
        return
      }

      const { gender, seeking, region, interests } = run.preferences
      const { data, error } = await getSupabase().rpc('find_or_enqueue_match', {
        p_gender: gender,
        p_seeking: seeking,
        p_region: region,
        p_interests: interests,
        p_ecdh_pub: ecdh.publicJwk,
        p_ecdh_sig: ecdh.signature,
        p_allow_global_fallback: run.expanded,
      })

      const result = data?.[0]
      if (result && !result.is_queued) {
        // Delivered even if the user cancelled meanwhile, because the chat already exists.
        // A resumed chat may use an older key, so ChatSession checks before promoting.
        if (!result.is_resumed) await this.#promote(result.matched_chat_id)
        this.#matched(result.matched_chat_id)
        return
      }
      if (this.#run !== run) return
      if (error && isPermanentError(error.code)) {
        this.#fail(explainSupabaseError(error.message, error.code), error.code)
        return
      }
      this.#publish(run, error !== null)
      this.#scheduleNext(run, error !== null)
    })
  }

  #scheduleNext(run: SearchRun, afterError: boolean): void {
    clearTimeout(run.timer)
    if (!run.quickChecked && !afterError) {
      run.quickChecked = true
      const delay = QUICK_CHECK_MS + Math.random() * QUICK_CHECK_SPREAD_MS
      run.timer = setTimeout(() => void this.#attempt(run), delay)
      return
    }
    const jitter = Math.random() * MAX_JITTER_MS
    const untilExpansion = run.startedAt + GLOBAL_FALLBACK_MS - Date.now()
    const expandNext = !run.expanded && (!afterError || untilExpansion <= RETRY_AFTER_ERROR_MS)
    const delay = expandNext
      ? Math.max(0, untilExpansion)
      : afterError
        ? RETRY_AFTER_ERROR_MS
        : CHECK_IN_MS
    run.timer = setTimeout(() => {
      if (expandNext) {
        run.expanded = true
        this.#publish(run, afterError)
      }
      void this.#attempt(run)
    }, delay + jitter)
  }

  async #checkForMissedMatch(run: SearchRun): Promise<void> {
    const chat = await findActiveRandomChat(this.#userId).catch(() => null)
    if (chat && this.#run === run) await this.#enter(chat)
  }

  // --- outcomes -----------------------------------------------------------------

  async #promote(chatId: string): Promise<void> {
    try {
      await promotePendingKeyPairToChat(chatId)
    } catch (error) {
      // The chat screen explains a missing key and offers a way out.
      if (!(error instanceof MissingKeyError)) throw error
    }
  }

  async #enter(chat: ChatRow): Promise<void> {
    await claimSessionKey(chat, this.#userId)
    this.#matched(chat.id)
  }

  #matched(chatId: string): void {
    this.#stop()
    this.setState({ phase: 'idle' })
    this.#onMatch(chatId)
  }

  #fail(message: string, code: string | null = null): void {
    this.#stop()
    this.setState({ phase: 'failed', message, code })
  }

  /** Takes a failure off the screen that something else now explains. */
  clearFailure(): void {
    if (this.getSnapshot().phase === 'failed') this.setState({ phase: 'idle' })
  }

  #publish(run: SearchRun, offline: boolean): void {
    if (this.#run !== run) return
    const { startedAt, expanded } = run
    this.setState({ phase: 'searching', startedAt, expanded, offline })
  }

  /** Stops every timer, listener and subscription. */
  #stop(): void {
    const run = this.#run
    this.#run = null
    if (run) {
      clearTimeout(run.timer)
      clearTimeout(run.editTimer)
      run.feed?.close()
    }
    window.removeEventListener('pagehide', this.#onPageHide)
    window.removeEventListener('pageshow', this.#onPageShow)
    window.removeEventListener('online', this.#onWake)
    document.removeEventListener('visibilitychange', this.#onWake)
  }

  // --- page lifecycle -----------------------------------------------------------

  /** Best effort: a keepalive request outlives the page, unlike a supabase-js call. */
  readonly #onPageHide = (): void => {
    if (!this.#run || !this.#accessToken) return
    void fetch(`${supabaseRest.url}/match_queue?user_id=eq.${this.#userId}`, {
      method: 'DELETE',
      keepalive: true,
      headers: {
        apikey: supabaseRest.apiKey,
        Authorization: `Bearer ${this.#accessToken}`,
      },
    }).catch(() => undefined)
  }

  /** The browser restored this page from its back/forward cache, so rejoin the queue. */
  readonly #onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted && this.#run) void this.#attempt(this.#run)
  }

  readonly #onWake = (): void => {
    if (document.visibilityState === 'visible' && this.#run) void this.#attempt(this.#run)
  }
}

// -----------------------------------------------------------------------------
// Trending interests
// -----------------------------------------------------------------------------

/** Shown when few people are waiting, so the lobby never looks empty. */
export const SUGGESTED_INTERESTS: readonly string[] = [
  'music',
  'movies',
  'gaming',
  'late night talks',
  'travel',
  'anime',
  'books',
  'cooking',
]

/** Tags of people waiting right now, most common first. Tonight's topic has its own card. */
export async function fetchTrendingInterests(): Promise<TrendingInterest[]> {
  const { data, error } = await getSupabase().rpc('get_trending_interests')
  if (error) throw new Error(explainSupabaseError(error.message, error.code || null))
  return data.filter(({ interest }) => interest !== TONIGHT_TAG)
}
