import { lazy, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import { useStore } from '../hooks/useStore.ts'
import { appFlow, type AppState } from '../lib/appFlow.ts'
import type { MatchmakingEngine } from '../lib/matchmaking.ts'
import { listNotices, notices } from '../lib/notices.ts'
import { preferences } from '../lib/preferences.ts'
import { countAttention, type SocialStore } from '../lib/social.ts'
import { ArrivalBanner } from './ArrivalBanner.tsx'
import { LazyBoundary } from './LazyBoundary.tsx'
import { ShellContext, type Shell } from './shell.ts'
import { SocialDrawer } from './SocialDrawer.tsx'
import { NoticeCenter } from './NoticeCenter.tsx'
import { PeoplePage } from './PeoplePage.tsx'
import { PersonSheet } from './PersonSheet.tsx'
import { PremiumSheet } from './PremiumSheet.tsx'
import type { PersonRef } from './ProfileCard.tsx'
import { SocialPanel } from './SocialPanel.tsx'
import { toasts } from '../lib/toasts.ts'

const loadSettings = () => import('./SettingsModal.tsx')
const SettingsModal = lazy(() => loadSettings().then((module) => ({ default: module.SettingsModal })))

function SettingsFailed({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    toasts.show('Settings could not be loaded. Check your connection and reload the page.')
    onClose()
  }, [onClose])
  return null
}

/** The frame around the lobby and the chats: a sidebar on wide screens, and the page of friends and history. */
export function AppShell({
  social,
  engine,
  userId,
  state,
  children,
}: {
  social: SocialStore
  engine: MatchmakingEngine
  userId: string
  state: AppState
  children: ReactNode
}) {
  const wide = useMediaQuery('(min-width: 64rem)')
  const { sidebar } = useStore(preferences)
  const socialState = useStore(social)
  const attention = countAttention(socialState)
  const [shown, setShown] = useState<{ person: PersonRef; chatId: string } | null>(null)
  const [page, setPage] = useState(false)
  const [settings, setSettings] = useState(false)
  const [premiumOpen, setPremiumOpen] = useState(false)
  const [bellAt, setBellAt] = useState<DOMRect | null>(null)
  const noticeState = useStore(notices)
  const newNotices = listNotices(noticeState, socialState.links).filter(
    (notice) => !noticeState.seen.includes(notice.key),
  ).length
  const open = wide ? sidebar : page

  const shell = useMemo<Shell>(
    () => ({
      attention,
      drawerOpen: open,
      toggleDrawer: () => {
        if (wide) preferences.set({ sidebar: !sidebar })
        else setPage((value) => !value)
      },
      openSettings: () => setSettings(true),
      openPremium: () => setPremiumOpen(true),
      newNotices,
      openNotices: setBellAt,
    }),
    [attention, open, wide, sidebar, newNotices],
  )
  const closeSettings = useMemo(() => () => setSettings(false), [])

  const showPerson = (person: PersonRef, chatId: string) => setShown({ person, chatId })
  const openSettings = () => {
    setPage(false)
    setSettings(true)
  }

  return (
    <ShellContext value={shell}>
      <div style={{ '--sidebar': wide && sidebar ? '19rem' : '0px' } as CSSProperties}>
        {wide && sidebar && (
          <aside
            aria-label="Chats"
            inert={page}
            className="slide-in fixed inset-y-0 left-0 z-10 w-(--sidebar) border-r border-line bg-surface"
          >
            <SocialPanel
              social={social}
              engine={engine}
              profile={state.profile}
              random={state.random}
              opened={state.opened}
              onClose={shell.toggleDrawer}
              onOpenPeople={() => setPage(true)}
              onShowPerson={showPerson}
              onOpenSettings={openSettings}
            />
          </aside>
        )}
        <SocialDrawer open={page} onOpenChange={setPage}>
          <PeoplePage
            social={social}
            engine={engine}
            random={state.random}
            opened={state.opened}
            onClose={() => setPage(false)}
            onShowPerson={showPerson}
            onOpenSettings={openSettings}
          />
        </SocialDrawer>
        {/* Horizontal movement is left to that page and to Swipe-to-Escape. */}
        <div inert={page} className="touch-pan-y touch-pinch-zoom pl-(--sidebar)">
          {children}
        </div>
      </div>
      <div style={{ '--sidebar': wide && open ? '19rem' : '0px' } as CSSProperties}>
        <ArrivalBanner
          links={socialState.links}
          onShowRequest={(personId) => {
            const card = appFlow.isWith(personId) ? document.querySelector('[aria-label="Friend request"]') : null
            if (card) card.scrollIntoView({ block: 'center', behavior: 'smooth' })
            else setBellAt(new DOMRect(window.innerWidth / 2, 0, 0, 0))
          }}
        />
      </div>
      {bellAt && (
        <NoticeCenter
          anchor={bellAt}
          social={social}
          onOpenChat={(chatId) => {
            setBellAt(null)
            appFlow.openFriend(chatId)
          }}
          onShowPerson={(person, chatId) => {
            setBellAt(null)
            setShown({ person, chatId })
          }}
          onClose={() => setBellAt(null)}
        />
      )}
      {shown && (
        <PersonSheet
          start="profile"
          person={shown.person}
          chatId={shown.chatId}
          userId={userId}
          link={socialState.links.get(shown.person.id) ?? null}
          online={socialState.online.has(shown.person.id)}
          social={social}
          onMessage={(chatId) => {
            setShown(null)
            setPage(false)
            appFlow.openFriend(chatId)
          }}
          onGone={() => appFlow.leaveChatsWith(shown.person.id)}
          onClose={() => setShown(null)}
        />
      )}
      {premiumOpen && <PremiumSheet onClose={() => setPremiumOpen(false)} />}
      {settings && (
        <LazyBoundary failed={<SettingsFailed onClose={closeSettings} />}>
          <SettingsModal profile={state.profile} userId={userId} onClose={closeSettings} />
        </LazyBoundary>
      )}
    </ShellContext>
  )
}
