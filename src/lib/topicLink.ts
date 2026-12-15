/**
 * Links for sharing. /?topic=anime,night-owl opens the lobby with those interests switched on,
 * and &invite=... says who sent it, so that the invite can count for them.
 */
import { APP_NAME } from './brand.ts'
import { premium } from './premium.ts'
import { normalizeInterests } from './storage.ts'
import { toasts } from './toasts.ts'

const TOPIC_PARAM = 'topic'

/**
 * Reads the tags and removes them from the address bar, so that reloading the page later does
 * not bring back a tag the user has removed. The caller saves them straight away.
 */
export function takeTopicLink(): string[] {
  const url = new URL(window.location.href)
  const raw = url.searchParams.get(TOPIC_PARAM)
  if (raw === null) return []
  url.searchParams.delete(TOPIC_PARAM)
  window.history.replaceState(window.history.state, '', url)
  // A leading # is how many people write a tag.
  return normalizeInterests(raw.split(',').map((tag) => tag.trim().replace(/^#+/, '')))
}

export function buildShareLink(tags: readonly string[]): string {
  const { inviteCode } = premium.getSnapshot()
  const parts = [
    tags.length > 0 && `${TOPIC_PARAM}=${tags.map(encodeURIComponent).join(',')}`,
    inviteCode && `invite=${inviteCode}`,
  ].filter(Boolean)
  return `${window.location.origin}/${parts.length > 0 ? `?${parts.join('&')}` : ''}`
}

async function share(url: string, text: string, copied: string): Promise<void> {
  if (window.matchMedia('(pointer: coarse)').matches && 'share' in navigator) {
    try {
      await navigator.share({ title: APP_NAME, text, url })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return // Closed by the user.
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toasts.show(copied)
  } catch {
    toasts.show(`Copy this link: ${url}`)
  }
}

/** The share sheet on phones, the clipboard everywhere else. */
export function shareTopicLink(tags: readonly string[]): Promise<void> {
  return share(buildShareLink(tags), `Meet someone who likes ${tags.join(', ')}`, 'Vibe link copied')
}

export function shareInvite(): Promise<void> {
  return share(
    buildShareLink([]),
    `Talk to a stranger on ${APP_NAME}. Anonymous, private and no sign-up.`,
    'Invite link copied. Send it to a friend.',
  )
}
