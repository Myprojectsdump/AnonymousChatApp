/**
 * The banner at the top of the screen when something arrives that is not in front of the user:
 * a message in another chat, a friend request, or the answer to one.
 */
import type { PersonRef } from '../components/ProfileCard.tsx'
import { Store } from './store.ts'

export type Banner = {
  id: number
  kind: 'message' | 'request' | 'accepted'
  person: PersonRef
  text: string
  /** Null for a request, which the app shows in the chat or under the bell. */
  open: (() => void) | null
}

/** Only the newest one is shown. Everything else stays counted in the chats and on the bell. */
class BannerStore extends Store<Banner | null> {
  #nextId = 1

  constructor() {
    super(null)
  }

  show(banner: Omit<Banner, 'id'>): void {
    this.setState({ ...banner, id: this.#nextId++ })
  }

  readonly dismiss = (): void => {
    if (this.getSnapshot()) this.setState(null)
  }
}

export const banners = new BannerStore()
