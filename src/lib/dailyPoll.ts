/**
 * The votes on today's poll. It knows nothing about the search that runs meanwhile, and it only
 * ever calls its own two database functions, so voting cannot disturb the queue.
 */
import type { DailyPollTotals } from '../types/database.ts'
import { utcDay } from './dailyPrompts.ts'
import { Store } from './store.ts'
import { getSupabase } from './supabase.ts'

export type PollChoice = 0 | 1

export type PollState = {
  /** UTC day of the poll these numbers belong to. */
  day: string
  counts: readonly [number, number]
  mine: PollChoice | null
  /** The last vote could not be saved. */
  failed: boolean
  /** True once the server has answered. Without it, the poll is not shown. */
  available: boolean
}

function read(day: string, totals: DailyPollTotals | undefined): PollState {
  const { option_a_count: a = 0, option_b_count: b = 0, my_choice: mine = null } = totals ?? {}
  return { day, counts: [a, b], mine: mine === 0 || mine === 1 ? mine : null, failed: false, available: true }
}

class DailyPollStore extends Store<PollState> {
  /** Counts up with every vote, so that an older answer never replaces a newer one. */
  #version = 0
  /** What the server said last. A vote that fails goes back to this. */
  #saved: PollState

  constructor() {
    const nothing = { ...read(utcDay(Date.now()), undefined), available: false }
    super(nothing)
    this.#saved = nothing
  }

  #accept(state: PollState): void {
    this.#saved = state
    this.setState(state)
  }

  /** The current numbers. Without a connection the last ones stay. */
  async refresh(): Promise<void> {
    const day = utcDay(Date.now())
    const version = this.#version
    const { data, error } = await getSupabase().rpc('get_daily_poll', { p_poll_date: day })
    if (!error && version === this.#version) this.#accept(read(day, data[0]))
  }

  /** Shown at once and corrected by the answer of the server. */
  async vote(choice: PollChoice): Promise<void> {
    const before = this.getSnapshot()
    if (before.mine === choice) return
    const version = ++this.#version
    const counts: [number, number] = [...before.counts]
    if (before.mine !== null) counts[before.mine] = Math.max(0, counts[before.mine] - 1)
    counts[choice] += 1
    this.setState({ ...before, counts, mine: choice, failed: false })
    const { data, error } = await getSupabase().rpc('vote_daily_poll', {
      p_poll_date: before.day,
      p_choice: choice,
    })
    if (version !== this.#version) return
    if (error) this.setState({ ...this.#saved, failed: true })
    else this.#accept(read(before.day, data[0]))
  }
}

export const dailyPoll = new DailyPollStore()
