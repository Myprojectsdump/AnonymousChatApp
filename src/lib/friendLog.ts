/**
 * What happened between two people, for the cards inside their chat: asked, accepted, declined.
 *
 * The server only keeps how things stand now, so this device writes down each step as it sees it.
 */
import { STORAGE_NAMESPACE } from './brand.ts'
import type { FriendLink } from './social.ts'
import { Store } from './store.ts'

const LOG_KEY = `${STORAGE_NAMESPACE}:friend-log`
const MAX_EVENTS = 200

/**
 * sent / received         a request, by this user or by the other person
 * friends                 it was accepted
 * refused / declined      by the other person, or by this user
 * withdrawn / taken_back  by this user, or by the other person
 */
const STEPS = ['sent', 'received', 'friends', 'refused', 'declined', 'withdrawn', 'taken_back'] as const
export type FriendStep = (typeof STEPS)[number]

export type FriendEvent = { linkId: string; chatId: string; step: FriendStep; at: string }

function isEvent(value: unknown): value is FriendEvent {
  if (typeof value !== 'object' || value === null) return false
  const text = (key: string) => typeof Reflect.get(value, key) === 'string'
  return text('linkId') && text('chatId') && text('at') && STEPS.some((step) => step === Reflect.get(value, 'step'))
}

function load(): readonly FriendEvent[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter(isEvent) : []
  } catch {
    return [] // Damaged or blocked storage: start empty.
  }
}

/** Null when this is known already, or when its time is not. */
function nextEvent(link: FriendLink, last: FriendEvent | undefined): FriendEvent | null {
  const { step } = link
  if (!step) return null
  const event = { linkId: link.id, chatId: link.dmChatId ?? link.originChatId, step, at: link.changedAt }
  if (step === 'sent' || step === 'received') return last?.step === step && last.chatId === event.chatId ? null : event
  // An answer belongs to a request. Ending a friendship is not announced in the chat.
  return last?.step === 'sent' || last?.step === 'received' ? event : null
}

class FriendLog extends Store<readonly FriendEvent[]> {
  constructor() {
    super(load())
    // Another tab has seen something.
    window.addEventListener('storage', (event) => {
      if (event.key === LOG_KEY) this.setState(load())
    })
  }

  /** Call with the complete, current list after every refresh. */
  track(links: ReadonlyMap<string, FriendLink>): void {
    const events = this.getSnapshot()
    const last = new Map(events.map((event) => [event.linkId, event]))
    const fresh = [...links.values()].flatMap((link) => nextEvent(link, last.get(link.id)) ?? [])
    if (fresh.length === 0) return
    const next = [...events, ...fresh].slice(-MAX_EVENTS)
    this.setState(next)
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(next))
    } catch {
      // Full storage only costs the cards after a reload.
    }
  }
}

export const friendLog = new FriendLog()
