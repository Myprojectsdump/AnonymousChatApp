import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useStore } from '../hooks/useStore.ts'
import { appFlow } from '../lib/appFlow.ts'
import { banners, type Banner } from '../lib/banners.ts'
import type { FriendLink } from '../lib/social.ts'
import { toasts } from '../lib/toasts.ts'
import { BubbleAvatar } from './BubbleAvatar.tsx'

const SHOWN_MS = { message: 5_500, request: 10_000, accepted: 8_000 } as const
/** A short flick upwards is enough to send it away. */
const FLICK_PX = 24

function BannerCard({ banner, link, onShowRequest }: { banner: Banner; link: FriendLink | null; onShowRequest: () => void }) {
  const { id, kind, person, text, open } = banner

  // The time only runs while somebody can see it.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') timer = setTimeout(banners.dismiss, SHOWN_MS[kind])
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [id, kind])

  return (
    <motion.div
      role="status"
      initial={{ y: '-130%' }}
      animate={{ y: 0 }}
      exit={{ y: '-130%', transition: { duration: 0.18, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.7, bottom: 0.1 }}
      onDragEnd={(_, { offset }) => offset.y < -FLICK_PX && banners.dismiss()}
      className="pointer-events-auto relative flex w-full max-w-md touch-none items-center gap-1.5 rounded-2xl border border-line-strong bg-surface-raised p-2 shadow-xl shadow-black/50"
    >
      <button
        type="button"
        onClick={() => {
          banners.dismiss()
          if (open) open()
          else onShowRequest()
        }}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 text-left"
      >
        <BubbleAvatar seed={person.avatarSeed} className="size-9 shrink-0" />
        <span className="min-w-0 flex-1">
          <bdi className="block truncate leading-tight font-semibold">{person.alias}</bdi>
          <span dir="auto" className="block truncate text-sm text-ink-muted">
            {text}
          </span>
        </span>
      </button>
      {kind === 'request' && link && (
        <button
          type="button"
          onClick={() => {
            banners.dismiss()
            appFlow.acceptRequest(link.id).catch((cause: unknown) => {
              toasts.show(cause instanceof Error ? cause.message : String(cause))
            })
          }}
          className="violet-fill min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold"
        >
          Accept
        </button>
      )}
      <button type="button" aria-label="Dismiss" onClick={banners.dismiss} className="btn-icon">
        <X aria-hidden className="size-4" />
      </button>
    </motion.div>
  )
}

/** Over every screen, under dialogs. */
export function ArrivalBanner({
  links,
  onShowRequest,
}: {
  links: ReadonlyMap<string, FriendLink>
  onShowRequest: (personId: string) => void
}) {
  const banner = useStore(banners)
  const link = (banner && links.get(banner.person.id)) ?? null
  // A request that has been answered or withdrawn in the meantime needs no banner.
  const current = banner && (banner.kind !== 'request' || link?.status === 'incoming') ? banner : null
  return (
    <div className="pointer-events-none fixed top-[max(0.5rem,env(safe-area-inset-top))] right-0 left-(--sidebar) z-40 flex justify-center px-2">
      <AnimatePresence mode="popLayout">
        {current && (
          <BannerCard
            key={current.id}
            banner={current}
            link={link}
            onShowRequest={() => onShowRequest(current.person.id)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
