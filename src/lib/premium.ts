/**
 * Premium is the choice of which gender to meet. Everyone else meets anyone. It is earned by
 * inviting one man and one woman, and the database decides all of it. This store only shows it.
 */
import { STORAGE_NAMESPACE } from './brand.ts'
import { Store } from './store.ts'
import { getSupabase } from './supabase.ts'
import { toasts } from './toasts.ts'

const INVITE_PARAM = 'invite'
const INVITE_KEY = `${STORAGE_NAMESPACE}:invite`
const INVITE_CODE = /^[0-9a-z]{6,20}$/i
/** The longest delay a timer can take. */
const MAX_TIMEOUT_MS = 2_147_483_647
const REFRESH_AFTER_MS = 20_000

export type PremiumState = {
  loaded: boolean
  /** Null without Premium. */
  until: string | null
  inviteCode: string | null
  rewardDays: number
  /** Friends whose invite has counted and is not used up yet. */
  men: number
  women: number
  /** Friends who have joined and not had a real chat yet. */
  waiting: number
}

function read(source: unknown, key: string): unknown {
  return typeof source === 'object' && source !== null ? Reflect.get(source, key) : undefined
}

/** Takes the code out of the address bar. It waits on this device until there is an account. */
export function takeInviteLink(): void {
  const url = new URL(window.location.href)
  const code = url.searchParams.get(INVITE_PARAM)
  if (code === null) return
  url.searchParams.delete(INVITE_PARAM)
  window.history.replaceState(window.history.state, '', url)
  if (!INVITE_CODE.test(code)) return
  try {
    localStorage.setItem(INVITE_KEY, code)
  } catch {
    // Storage is blocked. The app itself explains that elsewhere.
  }
}

class PremiumStore extends Store<PremiumState> {
  #expiry: ReturnType<typeof setTimeout> | undefined
  #loadedAt = 0

  constructor() {
    super({ loaded: false, until: null, inviteCode: null, rewardDays: 2, men: 0, women: 0, waiting: 0 })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - this.#loadedAt > REFRESH_AFTER_MS) void this.refresh()
    })
  }

  get active(): boolean {
    const { until } = this.getSnapshot()
    return until !== null && Date.parse(until) > Date.now()
  }

  /** After signing in: hands in an invite that this person came with, then loads their own. */
  async start(): Promise<void> {
    const code = localStorage.getItem(INVITE_KEY)
    if (code) {
      const { data, error } = await getSupabase().rpc('claim_invite', { p_code: code })
      if (!error) localStorage.removeItem(INVITE_KEY)
      if (data) toasts.show('Your friend’s invite is saved. It counts for them once you have had a chat.')
    }
    await this.refresh()
  }

  /** Without an answer, nothing changes. People then simply meet anyone. */
  async refresh(): Promise<void> {
    const { data, error } = await getSupabase().rpc('get_my_premium')
    if (error) return
    const before = this.getSnapshot()
    const until = read(data, 'premium_until')
    const code = read(data, 'invite_code')
    this.#loadedAt = Date.now()
    this.setState({
      loaded: true,
      until: typeof until === 'string' ? until : null,
      inviteCode: typeof code === 'string' ? code : null,
      rewardDays: Number(read(data, 'reward_days') ?? 2),
      men: Number(read(data, 'men') ?? 0),
      women: Number(read(data, 'women') ?? 0),
      waiting: Number(read(data, 'waiting') ?? 0),
    })
    const now = this.getSnapshot().until
    if (before.loaded && now && Date.parse(now) > Date.parse(before.until ?? '1970-01-01')) {
      toasts.show('Your invites worked. You can choose who you meet.')
    }
    this.#endOnTime()
  }

  #endOnTime(): void {
    clearTimeout(this.#expiry)
    const { until } = this.getSnapshot()
    if (!until) return
    const left = Date.parse(until) - Date.now()
    this.#expiry = setTimeout(
      () => {
        if (this.active) this.#endOnTime()
        else this.setState({ ...this.getSnapshot(), until: null })
      },
      Math.min(Math.max(0, left), MAX_TIMEOUT_MS),
    )
  }
}

export const premium = new PremiumStore()
