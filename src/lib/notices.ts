/**
 * The bell: friend requests that came in, and requests of this user that were accepted.
 *
 * Nothing extra is stored on the server. This device remembers which requests were still
 * waiting, so an answer given while the app was closed is noticed the next time it opens.
 */
import { STORAGE_NAMESPACE } from './brand.ts'
import type { FriendLink } from './social.ts'
import { Store } from './store.ts'

const NOTICES_KEY = `${STORAGE_NAMESPACE}:notices`
const MAX_ACCEPTED = 20

type Accepted = { linkId: string; at: string }

export type NoticeState = {
  /** This user's requests that nobody had answered at the last look. */
  waiting: readonly string[]
  accepted: readonly Accepted[]
  /** Keys of the notices that were on screen already. */
  seen: readonly string[]
}

export type Notice = { key: string; kind: 'request' | 'accepted'; link: FriendLink; at: string }

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

function load(): NoticeState {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(NOTICES_KEY) ?? 'null')
    if (typeof stored === 'object' && stored !== null) {
      const accepted: unknown = Reflect.get(stored, 'accepted')
      return {
        waiting: strings(Reflect.get(stored, 'waiting')),
        seen: strings(Reflect.get(stored, 'seen')),
        accepted: Array.isArray(accepted)
          ? accepted.filter(
              (item): item is Accepted => typeof item?.linkId === 'string' && typeof item?.at === 'string',
            )
          : [],
      }
    }
  } catch {
    // Damaged or blocked storage: start empty.
  }
  return { waiting: [], accepted: [], seen: [] }
}

/** Newest first. A request leaves the list once it is answered or withdrawn. */
export function listNotices(state: NoticeState, links: ReadonlyMap<string, FriendLink>): Notice[] {
  const byId = new Map([...links.values()].map((link) => [link.id, link]))
  const requests = [...links.values()]
    .filter((link) => link.status === 'incoming')
    .map((link): Notice => ({ key: `request:${link.id}:${link.changedAt}`, kind: 'request', link, at: link.changedAt }))
  const accepted = state.accepted.flatMap(({ linkId, at }): Notice[] => {
    const link = byId.get(linkId)
    return link?.status === 'friends' ? [{ key: `accepted:${linkId}:${at}`, kind: 'accepted', link, at }] : []
  })
  return [...requests, ...accepted].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

class NoticeStore extends Store<NoticeState> {
  constructor() {
    super(load())
    // Another tab has noticed or shown something.
    window.addEventListener('storage', (event) => {
      if (event.key === NOTICES_KEY) this.setState(load())
    })
  }

  #save(state: NoticeState): void {
    if (JSON.stringify(state) === JSON.stringify(this.getSnapshot())) return
    this.setState(state)
    try {
      localStorage.setItem(NOTICES_KEY, JSON.stringify(state))
    } catch {
      // Full storage only costs the memory of what was seen.
    }
  }

  /** Call with the complete, current list after every refresh. */
  track(links: ReadonlyMap<string, FriendLink>): void {
    const { waiting, accepted, seen } = this.getSnapshot()
    const all = [...links.values()]
    const friends = new Set(all.filter((link) => link.status === 'friends').map((link) => link.id))
    const asked = new Set(waiting)
    const now = new Date().toISOString()
    const fresh = [...friends].filter((id) => asked.has(id)).map((linkId) => ({ linkId, at: now }))
    const freshIds = new Set(fresh.map((item) => item.linkId))
    const next: NoticeState = {
      waiting: all.filter((link) => link.status === 'outgoing').map((link) => link.id),
      accepted: [
        ...fresh,
        ...accepted.filter((item) => friends.has(item.linkId) && !freshIds.has(item.linkId)),
      ].slice(0, MAX_ACCEPTED),
      seen,
    }
    const keys = new Set(listNotices(next, links).map((notice) => notice.key))
    this.#save({ ...next, seen: seen.filter((key) => keys.has(key)) })
  }

  markSeen(keys: readonly string[]): void {
    const state = this.getSnapshot()
    this.#save({ ...state, seen: [...new Set([...state.seen, ...keys])] })
  }
}

export const notices = new NoticeStore()
