/**
 * This user's standing with the server: the human check, name changes, link strikes and bans.
 * The database decides all of it. This store only shows it and asks.
 */
import { Store } from './store.ts'
import { explainRpcError, getSupabase } from './supabase.ts'

export const LINK_ATTEMPTS_ALLOWED = 2
export const NAME_CHANGES_PER_WEEK = 2

export type Standing = {
  loaded: boolean
  human: boolean
  banned: boolean
  /** Null while banned means that the ban does not end. */
  bannedUntil: string | null
  banReason: string | null
  linkAttempts: number
  nameChangesLeft: number
  nextNameChange: string | null
}

const UNKNOWN: Standing = {
  loaded: false,
  human: false,
  banned: false,
  bannedUntil: null,
  banReason: null,
  linkAttempts: 0,
  nameChangesLeft: NAME_CHANGES_PER_WEEK,
  nextNameChange: null,
}

function field(source: unknown, key: string): unknown {
  return typeof source === 'object' && source !== null ? Reflect.get(source, key) : undefined
}

function readText(source: unknown, key: string): string | null {
  const value = field(source, key)
  return typeof value === 'string' ? value : null
}

function readStanding(data: unknown): Standing {
  return {
    loaded: true,
    human: field(data, 'human') === true,
    banned: field(data, 'banned') === true,
    bannedUntil: readText(data, 'banned_until'),
    banReason: readText(data, 'ban_reason'),
    linkAttempts: Number(field(data, 'link_attempts') ?? 0),
    nameChangesLeft: Number(field(data, 'name_changes_left') ?? NAME_CHANGES_PER_WEEK),
    nextNameChange: readText(data, 'next_name_change'),
  }
}

class StandingStore extends Store<Standing> {
  constructor() {
    super(UNKNOWN)
  }

  /** Throws with a message for the user. */
  async load(): Promise<Standing> {
    const { data, error } = await getSupabase().rpc('get_my_standing')
    if (error) throw new Error(explainRpcError(error))
    this.setState(readStanding(data))
    return this.getSnapshot()
  }

  /** For moments when an old answer is good enough if the network fails. */
  async refresh(): Promise<void> {
    await this.load().catch(() => undefined)
  }

  markHuman(): void {
    this.setState({ ...this.getSnapshot(), human: true })
  }

  /** Tells the server that a link was refused, without saying which one. */
  async recordLinkAttempt(): Promise<Standing> {
    const { data, error } = await getSupabase().rpc('record_link_attempt')
    if (error) throw new Error(explainRpcError(error))
    this.setState(readStanding(data))
    return this.getSnapshot()
  }
}

export const standing = new StandingStore()

export async function changeName(alias: string, username: string): Promise<{ alias: string; username: string }> {
  const { data, error } = await getSupabase().rpc('change_name', { p_alias: alias, p_username: username })
  if (error) throw new Error(explainRpcError(error))
  await standing.refresh()
  return { alias: readText(data, 'alias') ?? alias, username: readText(data, 'username') ?? username }
}

export async function avoidPerson(chatId: string): Promise<void> {
  const { error } = await getSupabase().rpc('avoid_person', { p_chat_id: chatId })
  if (error) throw new Error(explainRpcError(error))
}

// -----------------------------------------------------------------------------
// Human check
// -----------------------------------------------------------------------------

export const MOODS = ['sleepy', 'happy', 'surprised', 'sad', 'cool', 'loving'] as const
export type Mood = (typeof MOODS)[number]

export type HumanPuzzle = { nonce: string; bits: number; target: Mood; tiles: Mood[] }

const isMood = (value: unknown): value is Mood => MOODS.some((mood) => mood === value)

export async function startHumanCheck(): Promise<HumanPuzzle> {
  const { data, error } = await getSupabase().rpc('start_human_check')
  if (error) throw new Error(explainRpcError(error))
  const tiles = field(data, 'tiles')
  const target = field(data, 'target')
  const nonce = readText(data, 'nonce')
  if (!nonce || !isMood(target) || !Array.isArray(tiles) || !tiles.every(isMood)) {
    throw new Error('The human check could not be loaded. Reload the page and try again.')
  }
  return { nonce, bits: Number(field(data, 'bits')), target, tiles }
}

const BATCH = 256

function leadingZeroBits(hash: Uint8Array): number {
  let bits = 0
  for (const byte of hash) {
    if (byte === 0) {
      bits += 8
      continue
    }
    return bits + Math.clz32(byte) - 24
  }
  return bits
}

/**
 * A small calculation that takes a phone a moment and a bot farm a lot of electricity. It runs
 * in short batches while the person looks at the puzzle, so nothing on screen freezes.
 */
export async function solvePuzzle({ nonce, bits }: HumanPuzzle, signal: AbortSignal): Promise<string> {
  const encoder = new TextEncoder()
  for (let start = 0; ; start += BATCH) {
    signal.throwIfAborted()
    const hashes = await Promise.all(
      Array.from({ length: BATCH }, (_, i) =>
        crypto.subtle.digest('SHA-256', encoder.encode(`${nonce}:${start + i}`)),
      ),
    )
    const found = hashes.findIndex((hash) => leadingZeroBits(new Uint8Array(hash)) >= bits)
    if (found >= 0) return String(start + found)
  }
}

/** False for a wrong answer. Each puzzle can be answered once. */
export async function finishHumanCheck(picks: readonly number[], solution: string): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('finish_human_check', {
    p_picks: [...picks],
    p_solution: solution,
  })
  if (error) throw new Error(explainRpcError(error))
  if (data) standing.markHuman()
  return data
}
