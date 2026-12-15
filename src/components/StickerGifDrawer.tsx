import { Search, X } from 'lucide-react'
import { useState } from 'react'
import { GIF_MOODS, STICKER_PACKS, searchGifs, type GifMood } from '../lib/assets.ts'
import type { IcebreakerGame, MessageBody } from '../lib/crypto.ts'
import { ReactionLoop } from './art/ReactionLoop.tsx'
import { StickerArt } from './art/StickerArt.tsx'
import { GAME_NAMES } from '../lib/games.ts'
import { ConversationTip } from './ConversationTip.tsx'
import { GAME_ICONS } from './gameIcons.ts'

const GAMES: readonly (readonly [IcebreakerGame, string])[] = [
  ['rps', 'Best of luck'],
  ['mind', 'Pick the same thing'],
  ['quiz', 'Who knows it?'],
  ['riddle', 'Guess the film'],
  ['wyr', 'Two choices, pick one'],
  ['2t1l', 'Can they spot your lie?'],
]

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="segment min-w-11 shrink-0 font-semibold"
    >
      {children}
    </button>
  )
}

/** Sends only an id and a description. The drawings are already on both devices. */
export function StickerGifDrawer({
  start,
  onPick,
  onPlay,
  onIdea,
  onClose,
}: {
  /** What to show first. */
  start: 'stickers' | 'games'
  onPick: (body: MessageBody) => void
  onPlay: (game: IcebreakerGame) => void
  onIdea: (text: string) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'stickers' | 'gifs' | 'games'>(start)
  const [packId, setPackId] = useState(STICKER_PACKS[0]?.id)
  const [mood, setMood] = useState<GifMood>('Laugh')
  const [query, setQuery] = useState('')
  const pack = STICKER_PACKS.find((item) => item.id === packId)
  const gifs = searchGifs(query, mood)

  return (
    <section
      aria-label="Stickers, GIFs and games"
      className="sheet-in mx-auto mb-2 flex h-[min(19rem,42dvh)] low:h-52 chat-width flex-col rounded-3xl border border-line-strong bg-surface p-2.5"
    >
      <div className="flex items-center gap-1 pb-2">
        <TabButton active={tab === 'stickers'} onClick={() => setTab('stickers')}>
          Stickers
        </TabButton>
        <TabButton active={tab === 'gifs'} onClick={() => setTab('gifs')}>
          GIFs
        </TabButton>
        <TabButton active={tab === 'games'} onClick={() => setTab('games')}>
          Games
        </TabButton>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="btn-icon ml-auto"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>

      {tab === 'games' ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GAMES.map(([id, hint]) => {
              const Icon = GAME_ICONS[id]
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onPlay(id)}
                    className="card flex h-full min-h-14 w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-line-strong"
                  >
                    <Icon aria-hidden className="size-5.5 shrink-0 text-amber" />
                    <span className="min-w-0">
                      <span className="block text-sm leading-tight font-semibold">{GAME_NAMES[id]}</span>
                      <span className="block text-xs text-ink-muted">{hint}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-2">
            <ConversationTip onUse={onIdea} />
          </div>
        </div>
      ) : tab === 'stickers' ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl bg-canvas p-2">
            <ul className="grid grid-cols-4 gap-1 sm:grid-cols-7">
              {pack?.stickers.map((sticker) => (
                <li key={sticker.id}>
                  <button
                    type="button"
                    onClick={() =>
                      onPick({
                        type: 'sticker',
                        packId: pack.id,
                        stickerId: sticker.id,
                        alt: sticker.alt,
                      })
                    }
                    className="grid aspect-square w-full place-items-center rounded-xl p-1.5 transition-colors hover:bg-surface-raised"
                  >
                    <StickerArt stickerId={sticker.id} alt={sticker.alt} className="size-full" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex overflow-x-auto pt-2 sm:gap-1 [scrollbar-width:none]">
            {STICKER_PACKS.map((item) => (
              <TabButton key={item.id} active={item.id === packId} onClick={() => setPackId(item.id)}>
                {item.name}
              </TabButton>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="text-box mb-2 flex min-h-11 items-center gap-2 rounded-2xl px-3 focus-within:outline-2 focus-within:outline-cyan">
            <Search aria-hidden className="size-4 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search reactions"
              aria-label="Search reactions"
              className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-ink-muted"
            />
          </label>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl bg-canvas p-2">
            {gifs.length === 0 ? (
              <p className="p-6 text-center text-ink-muted">
                Nothing matches “{query}”. Try a feeling, like happy or tired.
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {gifs.map((gif) => (
                  <li key={gif.id}>
                    <button
                      type="button"
                      onClick={() => onPick({ type: 'gif', gifId: gif.id, label: gif.label })}
                      className="block w-full rounded-xl transition-transform hover:scale-[1.03]"
                    >
                      <ReactionLoop gifId={gif.id} label={gif.label} className="w-full" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex overflow-x-auto pt-2 sm:gap-1 [scrollbar-width:none]">
            {GIF_MOODS.map((item) => (
              <TabButton
                key={item}
                active={query.trim() === '' && item === mood}
                onClick={() => {
                  setMood(item)
                  setQuery('')
                }}
              >
                {item}
              </TabButton>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
