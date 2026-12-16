import { MotionConfig } from 'framer-motion'
import { LoaderCircle } from 'lucide-react'
import { Suspense, lazy, useEffect } from 'react'
import { HillScene } from './components/art/Scenery.tsx'
import { AppShell } from './components/AppShell.tsx'
import { BannedScreen } from './components/BannedScreen.tsx'
import { BubbleAvatar } from './components/BubbleAvatar.tsx'
import { ChatView } from './components/ChatView.tsx'
import { HumanCheck } from './components/HumanCheck.tsx'
import { LobbyPanel } from './components/LobbyPanel.tsx'
import { SetupNotice } from './components/SetupNotice.tsx'
import { TermsGateModal } from './components/TermsGateModal.tsx'
import { Toaster } from './components/Toaster.tsx'
import { useStore } from './hooks/useStore.ts'
import { appFlow, type AppScreen, type AppState } from './lib/appFlow.ts'
import { APP_NAME } from './lib/brand.ts'
import type { MatchmakingEngine } from './lib/matchmaking.ts'
import { standing } from './lib/standing.ts'

const DiagnosticsDashboard = lazy(() =>
  import('./components/DiagnosticsDashboard.tsx').then((module) => ({
    default: module.DiagnosticsDashboard,
  })),
)

const isDebug = new URLSearchParams(window.location.search).get('debug') === '1'

function StartingScreen({ error }: { error: string | null }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center p-6 text-center">
      <HillScene className="fixed inset-x-0 bottom-0 -z-10 h-64 w-full" />
      <BubbleAvatar seed="amaze" headphones className="size-24" looking={!error} />
      {error ? (
        <>
          <h1 className="mt-5 font-display text-2xl font-semibold">{APP_NAME} could not connect</h1>
          <p role="alert" className="mt-2 text-ink-muted">
            {error}
          </p>
          <button type="button" onClick={() => void appFlow.retryStart()} className="btn-primary mt-6 w-full">
            Try again
          </button>
        </>
      ) : (
        <p role="status" className="mt-5 flex items-center gap-2 text-ink-muted">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Opening {APP_NAME}
        </p>
      )}
    </main>
  )
}

function Lobby({ engine, state }: { engine: MatchmakingEngine; state: AppState }) {
  const search = useStore(engine)
  return (
    <LobbyPanel
      profile={state.profile}
      search={search}
      linkedTags={state.linkedTags}
      onDismissLinkedTags={appFlow.dismissLinkedTags}
      onProfileChange={appFlow.changeProfile}
      tonight={state.tonight}
      onSearch={appFlow.search}
      onSearchTonight={appFlow.searchTonight}
      onDropTonight={appFlow.dropTonight}
      onCancel={appFlow.cancelSearch}
    />
  )
}

/** The night outside, around the terms on wide screens. */
function GateBackdrop() {
  return (
    <div aria-hidden className="fixed inset-0 overflow-hidden max-sm:hidden">
      <HillScene cat className="absolute inset-x-0 bottom-0 h-[55%] w-full" />
      <BubbleAvatar seed="amaze" headphones className="absolute top-[22%] left-[calc(50%-30rem)] size-40 max-lg:hidden -rotate-6" />
      <BubbleAvatar seed="maple" flipped cheerful className="absolute top-[42%] right-[calc(50%-29rem)] size-32 max-lg:hidden rotate-6" />
    </div>
  )
}

function MainScreen({ screen, state }: { screen: Extract<AppScreen, { name: 'main' }>; state: AppState }) {
  const { opened, random } = state
  const session = opened?.session ?? random
  const myStanding = useStore(standing)
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void standing.refresh()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  if (myStanding.banned) return <BannedScreen standing={myStanding} userId={screen.userId} />
  return (
    <>
      <AppShell social={screen.social} engine={screen.engine} userId={screen.userId} state={state}>
        {session ? (
          // The same key when a random chat becomes a friend DM, so nothing on screen is lost.
          <ChatView
            key={session.chatId}
            session={session}
            place={opened?.kind ?? 'random'}
            social={screen.social}
            engine={screen.engine}
            userId={screen.userId}
            random={opened ? random : null}
          />
        ) : (
          <Lobby engine={screen.engine} state={state} />
        )}
      </AppShell>
      {state.humanCheck && (
        <HumanCheck onPassed={appFlow.passHumanCheck} onClose={appFlow.closeHumanCheck} />
      )}
      <Toaster />
    </>
  )
}

function ChatApp() {
  const state = useStore(appFlow)
  const { screen } = state
  useEffect(() => appFlow.start(), [])

  switch (screen.name) {
    case 'setup':
      return (
        <main className="mx-auto max-w-xl px-4 py-14">
          <p className="mb-6 flex items-center gap-2 font-display text-lg font-semibold">
            <img src="/favicon.svg" alt="" className="size-7" />
            {APP_NAME}
          </p>
          <SetupNotice problem={screen.problem} />
        </main>
      )
    case 'terms':
      return (
        <>
          <GateBackdrop />
          <TermsGateModal
            busy={screen.busy}
            error={screen.error}
            onAccept={() => void appFlow.acceptTerms()}
          />
        </>
      )
    case 'starting':
      return <StartingScreen error={screen.error} />
    case 'main':
      return <MainScreen screen={screen} state={state} />
  }
}

export function App() {
  if (!isDebug) {
    return (
      <MotionConfig reducedMotion="user">
        <ChatApp />
      </MotionConfig>
    )
  }
  return (
    <Suspense fallback={null}>
      <DiagnosticsDashboard />
    </Suspense>
  )
}
