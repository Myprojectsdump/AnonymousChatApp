import { Download, LoaderCircle, Share2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import type { ChatMessage, ChatPartner, IcebreakerAnswers } from '../lib/chatSession.ts'
import { describeResult, rightAnswer, type GameCard } from '../lib/games.ts'
import { canShareMoment, describeContent } from '../lib/messageText.ts'
import {
  MAX_STORY_MESSAGES,
  coverNames,
  renderStoryCard,
  stillOf,
  type StoryContent,
  type StoryItem,
} from '../lib/storyCard.ts'
import { toasts } from '../lib/toasts.ts'
import { ReactionLoop } from './art/ReactionLoop.tsx'
import { StickerArt } from './art/StickerArt.tsx'
import { Modal } from './Modal.tsx'

const FILE_NAME = 'amaze-chat-moment.png'
/** Messages offered before and after the one that was chosen. */
const AROUND = 6

type Choice = { tone: 'plain' | 'picked' | 'right' | 'lie'; chips: string[] }

/** The same marks as on the card in the chat, without anybody's name. */
function markChoice(card: GameCard, index: number, mine: boolean, myPick: number, theirPick: number): Choice {
  if (card.game === '2t1l') {
    const [lie, guess] = mine ? [myPick, theirPick] : [theirPick, myPick]
    const chips = [lie === index && 'The lie', guess === index && (mine ? 'Their guess' : 'Your guess')]
    return { tone: lie === index ? 'lie' : guess === index ? 'picked' : 'plain', chips: chips.filter((chip) => chip !== false) }
  }
  const right = rightAnswer(card) === index
  const chips = [myPick === index && 'You', theirPick === index && 'Stranger'].filter((chip) => chip !== false)
  return { tone: right ? 'right' : chips.length > 0 ? 'picked' : 'plain', chips }
}

async function toStory(
  message: ChatMessage,
  answers: IcebreakerAnswers | undefined,
  names: readonly string[],
  list: HTMLElement | null,
): Promise<StoryItem | null> {
  const { content, mine } = message
  const clean = (text: string) => coverNames(text, names)
  let story: StoryContent | null = null
  if (content.type === 'text') story = { type: 'text', text: clean(content.text) }
  else if (content.type === 'icebreaker_prompt' && answers?.mine && answers.partner) {
    const [myPick, theirPick] = [answers.mine.choice, answers.partner.choice]
    story = {
      type: 'card',
      question: clean(content.question),
      options: content.options.map((option, index) => ({
        text: clean(option),
        ...markChoice(content, index, mine, myPick, theirPick),
      })),
      result: describeResult(content, mine, myPick, theirPick),
    }
  } else if (content.type === 'sticker' || content.type === 'gif') {
    const svg = list?.querySelector<SVGSVGElement>(`[data-art="${CSS.escape(message.id)}"] svg`)
    if (svg) story = await stillOf(svg, content.type === 'sticker' ? 300 : 480)
  }
  return story && { mine, content: story }
}

type Picture = { key: string; url: string; file: File } | { key: string; problem: string }

/** Draws the picture again whenever the choice changes. The last one stays until then. */
function usePicture(
  key: string,
  chosen: readonly ChatMessage[],
  answers: ReadonlyMap<string, IcebreakerAnswers>,
  names: readonly string[],
  listRef: RefObject<HTMLElement | null>,
): Picture | null {
  const [picture, setPicture] = useState<Picture | null>(null)
  const latest = useRef({ chosen, answers, names })
  useEffect(() => {
    latest.current = { chosen, answers, names }
  })
  useEffect(() => {
    let cancelled = false
    let url: string | null = null
    const draw = async () => {
      const now = latest.current
      const items: StoryItem[] = []
      for (const message of now.chosen) {
        const item = await toStory(message, now.answers.get(message.id), now.names, listRef.current)
        if (item) items.push(item)
      }
      const blob = await renderStoryCard(items)
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setPicture({ key, url, file: new File([blob], FILE_NAME, { type: 'image/png' }) })
    }
    draw().catch((error: unknown) => {
      if (!cancelled) setPicture({ key, problem: error instanceof Error ? error.message : String(error) })
    })
    return () => {
      cancelled = true
      // The next picture is a moment away, and this one is on the screen until then.
      if (url) setTimeout(URL.revokeObjectURL, 10_000, url)
    }
  }, [key, listRef])
  return picture
}

function download(url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = FILE_NAME
  link.click()
}

/** Phones open their share sheet. A computer keeps the file instead. */
function canSharePictures(): boolean {
  const file = new File([], FILE_NAME, { type: 'image/png' })
  return window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] }) === true
}

type ShareMomentModalProps = {
  /** The message the menu was opened on. */
  startId: string
  messages: readonly ChatMessage[]
  answers: ReadonlyMap<string, IcebreakerAnswers>
  partner: ChatPartner | null
  onClose: () => void
}

export function ShareMomentModal({ startId, messages, answers, partner, onClose }: ShareMomentModalProps) {
  const { profile } = useStore(appFlow)
  const [chosenIds, setChosenIds] = useState<readonly string[]>([startId])
  const [shares] = useState(canSharePictures)
  const listRef = useRef<HTMLUListElement>(null)
  const names = useMemo(
    () => [partner?.alias, partner?.username, profile.alias, profile.username].filter((name) => typeof name === 'string'),
    [partner, profile],
  )

  // Looked up again on every change, so a message that is deleted meanwhile leaves the picture.
  const all = messages.filter((message) => canShareMoment(message, answers.get(message.id)))
  const start = all.findIndex((message) => message.id === startId)
  const offered = start === -1 ? all.slice(-AROUND) : all.slice(Math.max(0, start - AROUND), start + AROUND + 1)
  const chosen = offered.filter((message) => chosenIds.includes(message.id))
  const key = chosen.map((message) => `${message.id}:${message.updatedAt}`).join()
  const picture = usePicture(key, chosen, answers, names, listRef)
  const ready = picture && 'file' in picture && picture.key === key && chosen.length > 0 ? picture : null

  useEffect(() => {
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' })
  }, [])

  /** The choice is always one unbroken piece of the conversation. */
  function toggle(index: number) {
    const picked = offered.flatMap(({ id }, at) => (chosenIds.includes(id) ? at : []))
    const [first = index, last = index] = [picked[0], picked.at(-1)]
    let range: [number, number] = [index, index]
    if (picked.length > 0) {
      if (index === first - 1) range = [index, Math.min(last, index + MAX_STORY_MESSAGES - 1)]
      else if (index === last + 1) range = [Math.max(first, index - MAX_STORY_MESSAGES + 1), index]
      else if (index === first && last > first) range = [first + 1, last]
      else if (index === last && last > first) range = [first, last - 1]
    }
    setChosenIds(offered.slice(range[0], range[1] + 1).map(({ id }) => id))
  }

  async function share() {
    if (!ready) return
    try {
      await navigator.share({ files: [ready.file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return // Closed by the user.
      download(ready.url)
      toasts.show('Sharing did not work here, so the picture was saved instead.')
    }
  }


  return (
    <Modal labelledBy="moment-title" onClose={onClose} sheet className="sm:max-w-3xl!">
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
        <div className="flex items-center gap-2">
          <h2 id="moment-title" className="flex-1 font-display text-xl font-semibold">
            Share this moment
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="btn-icon -mr-2 size-11!">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="mt-2 gap-5 sm:flex">
          <div className="relative mx-auto aspect-[9/16] h-[min(26rem,40dvh)] shrink-0 overflow-hidden rounded-2xl border border-line-strong bg-canvas sm:h-[min(30rem,64dvh)]">
            {picture && 'url' in picture && (
              <img
                src={picture.url}
                alt={`Picture with ${chosen.length} ${chosen.length === 1 ? 'message' : 'messages'}, showing only You and Stranger`}
                className={`size-full transition-opacity duration-200 ${ready ? '' : 'opacity-60'}`}
              />
            )}
            {!ready && (
              <p role="status" className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-ink-muted">
                {chosen.length === 0 ? (
                  'These messages were deleted.'
                ) : picture && 'problem' in picture ? (
                  picture.problem
                ) : (
                  <>
                    <LoaderCircle aria-hidden className="size-6 animate-spin" />
                    <span className="sr-only">Drawing the picture</span>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="mt-3 flex min-w-0 flex-1 flex-col sm:mt-0">
            <p id="moment-hint" className="text-sm text-ink-muted">
              Pick up to {MAX_STORY_MESSAGES} messages in a row.
            </p>
            <ul
              ref={listRef}
              aria-describedby="moment-hint"
              className="mt-2 grid max-h-[22dvh] grid-cols-1 min-h-24 content-start gap-1 overflow-y-auto overscroll-contain sm:max-h-[42dvh]"
            >
              {offered.map((message, index) => {
                const { id, mine, content } = message
                const picked = chosenIds.includes(id)
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      onClick={() => toggle(index)}
                      className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-1.5 text-left text-sm ${
                        picked ? 'border-cyan/60 bg-cyan/12' : 'border-transparent bg-canvas/50 hover:bg-surface-raised'
                      }`}
                    >
                      <span className={`w-14 shrink-0 text-xs font-semibold ${mine ? 'text-violet-text' : 'text-cyan'}`}>
                        {mine ? 'You' : 'Stranger'}
                      </span>
                      <span dir="auto" className="min-w-0 flex-1 truncate">
                        {describeContent(content)}
                      </span>
                      {(content.type === 'sticker' || content.type === 'gif') && (
                        <span data-art={id} aria-hidden className="shrink-0">
                          {content.type === 'sticker' ? (
                            <StickerArt stickerId={content.stickerId} alt="" className="size-8" />
                          ) : (
                            <ReactionLoop gifId={content.gifId} label={content.label} className="h-8 w-11" />
                          )}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2.5 text-xs text-ink-muted">
              Made on this device. Names, times and safety codes are left out. Check the words yourself before you
              share them.
            </p>
            <div className={`mt-3 grid gap-2 ${shares ? 'grid-cols-2' : ''}`}>
              {shares && (
                <button type="button" disabled={!ready} onClick={() => void share()} className="btn-primary">
                  <Share2 aria-hidden className="size-5" />
                  Share
                </button>
              )}
              <button
                type="button"
                disabled={!ready}
                onClick={() => ready && download(ready.url)}
                className={shares ? 'btn-secondary' : 'btn-primary'}
              >
                <Download aria-hidden className="size-5" />
                Download PNG
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
