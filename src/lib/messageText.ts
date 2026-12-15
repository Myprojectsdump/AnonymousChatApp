import type { MessageContent } from './chatSession.ts'
import { GAME_NAMES } from './games.ts'

/** One line of plain text for quotes and menus. */
export function describeContent(content: MessageContent): string {
  switch (content.type) {
    case 'text':
      return content.text.slice(0, 160)
    case 'sticker':
      return `Sticker: ${content.alt}`
    case 'gif':
      return `GIF: ${content.label}`
    case 'icebreaker_prompt':
      return content.game === 'wyr' ? `Would you rather: ${content.options.join(' or ')}` : GAME_NAMES[content.game]
    case 'deleted':
      return 'Message deleted'
    case 'link':
      return 'Hidden: it contained a link'
    default:
      return 'Message not available'
  }
}
