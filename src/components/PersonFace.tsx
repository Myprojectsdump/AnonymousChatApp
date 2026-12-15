import { BubbleAvatar } from './BubbleAvatar.tsx'
import type { PersonRef } from './ProfileCard.tsx'

export type ShowPerson = (person: PersonRef, chatId: string) => void

/** A face with a green dot while that person is online. */
function PersonAvatar({ seed, online, className }: { seed: string; online: boolean; className: string }) {
  return (
    <span className="relative block shrink-0">
      <BubbleAvatar seed={seed} className={className} />
      {online && (
        <span
          aria-hidden
          data-testid="online-dot"
          className="absolute right-0 bottom-0.5 size-3.5 rounded-full border-3 border-surface bg-emerald"
        />
      )}
    </span>
  )
}

/** A face that opens the profile. */
export function Face({ person, online, onShow }: { person: PersonRef; online: boolean; onShow: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Profile of ${person.alias}`}
      title="See their profile"
      onClick={onShow}
      className="my-1.5 ml-2 shrink-0 rounded-2xl p-1 transition-[scale] duration-300 hover:scale-108"
    >
      <PersonAvatar seed={person.avatarSeed} online={online} className="size-12" />
    </button>
  )
}
