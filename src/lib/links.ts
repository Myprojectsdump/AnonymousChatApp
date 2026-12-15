/**
 * Finds web addresses and email addresses in text, also when they are disguised.
 *
 * Messages are end-to-end encrypted, so no server can look for links in them. The app does it
 * on both ends: it refuses to send one, and it refuses to show one, whoever sent it.
 *
 * The same rule as app_private.contains_link() in supabase/migration.sql, which checks names
 * and interests. Keep the two in step.
 */
import type { MessageBody } from './crypto.ts'

const INVISIBLE = /[­​-‏⁠﻿]/g
const SPELLED_DOT = /\s*(\[\s*(\.|dot)\s*\]|\(\s*(\.|dot)\s*\)|\{\s*(\.|dot)\s*\}|\sdot\s|。|｡)\s*/g

const LINK_PATTERNS = [
  /https?\s*:|hxxps?\s*:|\bwww\s*\./,
  /[a-z0-9-]\.(com|net|org|info|biz|xyz|io|ly|tv|cc|ws|tk|cf|gq|pw|ru|cn)\b/,
  /[a-z0-9-]\.(co|com|net|org)\.[a-z]{2}\b/,
  // These endings are also everyday words ("that was great.fun times"), so on their own they
  // count only after a name with a digit or a hyphen.
  /[a-z0-9-]*[0-9-][a-z0-9-]*\.(online|site|website|shop|store|link|click|live|app|dev|ml|ga|top|vip|icu|club|space|fun|pro|gg|gl|page|zip|mov)\b/,
  /[a-z0-9-]\.[a-z]{2,10}\/[a-z0-9]/,
  /[a-z0-9._-]@[a-z0-9-]+\.[a-z]{2}/,
  /\b(\d{1,3}\.){3}\d{1,3}\b/,
]

export function containsLink(text: string): boolean {
  const clean = text.normalize('NFKC').toLowerCase().replace(INVISIBLE, '').replace(SPELLED_DOT, '.')
  return LINK_PATTERNS.some((pattern) => pattern.test(clean))
}

/** Looks at every piece of text inside a message, including the ones a tampered app could add. */
export function bodyContainsLink(body: MessageBody): boolean {
  switch (body.type) {
    case 'text':
      return containsLink(body.text)
    case 'sticker':
      return containsLink(body.alt)
    case 'gif':
      return containsLink(body.label)
    case 'icebreaker_prompt':
      return [body.question, ...body.options].some(containsLink)
    case 'icebreaker_answer':
      return false
  }
}
