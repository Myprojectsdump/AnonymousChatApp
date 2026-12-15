import type { RealtimeChannel, RealtimeChannelOptions } from '@supabase/supabase-js'
import { getSupabase } from './supabase.ts'

export type RealtimeHealth = 'connecting' | 'live' | 'down'

export type RealtimeFeed = {
  /** Settles on the first join, or after a timeout so a blocked websocket cannot stall the app. */
  joined: Promise<void>
  /** Ephemeral message to the other subscribers of a shared topic. Dropped while offline. */
  broadcast: (event: string, payload: Record<string, unknown>) => void
  close: () => void
}

const JOIN_TIMEOUT_MS = 5_000
const REOPEN_DELAY_MS = 3_000

/** Shared topics that are still leaving. Opening one again has to wait for that. */
const closingTopics = new Map<string, Promise<unknown>>()

/**
 * A postgres_changes subscription that heals itself and says when to re-check the database.
 *
 * SUBSCRIBED only means the channel joined; the server starts streaming table changes
 * slightly later and then sends a `system` event. Rows written in between are never
 * delivered, so `onReady` fires at both moments, and again after every reconnect. Callers
 * use it to query for anything they missed.
 */
export function openRealtimeFeed(options: {
  /** The exact topic when `shared`, otherwise a prefix for a private, unique one. */
  name: string
  /** Both chat partners join the same topic, which broadcasts need. */
  shared?: boolean
  config?: RealtimeChannelOptions['config']
  bind: (channel: RealtimeChannel) => void
  onReady: () => void
  /** After every join, including rejoins. */
  onSubscribed?: (channel: RealtimeChannel) => void
  onHealth?: (health: RealtimeHealth) => void
}): RealtimeFeed {
  const supabase = getSupabase()
  let closed = false
  let channel: RealtimeChannel | null = null
  let live = false
  let reopenTimer: ReturnType<typeof setTimeout> | undefined
  let settleJoined: () => void = () => undefined
  const joined = new Promise<void>((resolve) => {
    settleJoined = resolve
  })
  const joinTimer = setTimeout(settleJoined, JOIN_TIMEOUT_MS)

  function open() {
    if (closed) return
    // Removing a channel is asynchronous, and asking for its name straight away would return
    // the one that is still closing. Private topics avoid that with a unique name. A shared
    // topic, such as a DM that is closed and opened again at once, waits.
    const closing = options.shared ? closingTopics.get(options.name) : undefined
    if (closing) {
      void closing.then(open)
      return
    }
    const current = supabase.channel(
      options.shared ? options.name : `${options.name}:${crypto.randomUUID()}`,
      options.config ? { config: options.config } : undefined,
    )
    channel = current
    options.bind(current)
    current
      .on('system', {}, (payload) => {
        if (!closed && payload.status === 'ok') options.onReady()
      })
      .subscribe((status) => {
        if (closed || channel !== current) return
        live = status === 'SUBSCRIBED'
        if (live) {
          options.onHealth?.('live')
          settleJoined()
          options.onSubscribed?.(current)
          options.onReady()
          return
        }
        options.onHealth?.('down')
        // The client rejoins by itself after errors and timeouts, but never after CLOSED.
        if (status === 'CLOSED') {
          clearTimeout(reopenTimer)
          reopenTimer = setTimeout(open, REOPEN_DELAY_MS)
        }
      })
  }

  open()

  return {
    joined,
    broadcast(event, payload) {
      // Without this check the client would fall back to an HTTP request per event.
      if (live && channel) void channel.send({ type: 'broadcast', event, payload })
    },
    close() {
      closed = true
      live = false
      clearTimeout(joinTimer)
      clearTimeout(reopenTimer)
      settleJoined()
      if (channel) {
        const leaving: Promise<unknown> = supabase
          .removeChannel(channel)
          .catch(() => undefined)
          .finally(() => {
            if (closingTopics.get(options.name) === leaving) closingTopics.delete(options.name)
          })
        if (options.shared) closingTopics.set(options.name, leaving)
      }
      channel = null
    },
  }
}
