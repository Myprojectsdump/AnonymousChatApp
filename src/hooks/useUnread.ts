import type { ChatSession } from '../lib/chatSession.ts'
import { compareTimestamps, getReadMarker } from '../lib/storage.ts'
import { useStore } from './useStore.ts'

/** Messages that arrived in a chat since this device last had it on screen. */
export function useUnread(session: ChatSession): number {
  const { messages } = useStore(session)
  const readUntil = getReadMarker(session.chatId)
  return messages.filter(
    (message) => !message.mine && (!readUntil || compareTimestamps(message.createdAt, readUntil) > 0),
  ).length
}
