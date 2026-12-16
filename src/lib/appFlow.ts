/**
 * The app's single flow, kept outside React so that StrictMode, re-renders and screen
 * changes cannot start it twice or lose it:
 *
 *   setup notice | terms gate -> session bootstrap -> main screen
 *
 * On the main screen the random chat and the lobby form the base. A friend DM or a past chat
 * opens on top of it, while the random chat, or the search for one, carries on underneath.
 */
import { ChatSession, findActiveRandomChat, skipCurrentChat } from './chatSession.ts'
import { MatchmakingEngine, type SearchPreferences } from './matchmaking.ts'
import { alerts, onAlertTapped, takeAlertLink, type AlertTarget } from './alerts.ts'
import { banners } from './banners.ts'
import { TONIGHT_TAG } from './dailyPrompts.ts'
import { describeContent } from './messageText.ts'
import { playCue } from './preferences.ts'
import { premium, takeInviteLink } from './premium.ts'
import { SocialStore, type FriendLink } from './social.ts'
import { changeName, standing } from './standing.ts'
import {
  BootstrapError,
  bootstrapDeviceSession,
  eraseDeviceData,
  getActiveInterests,
  loadProfile,
  pushProfile,
  saveProfile,
  setTermsAccepted,
  type DeviceProfile,
  type DeviceSession,
  type ProfilePatch,
} from './storage.ts'
import { STORAGE_NAMESPACE } from './brand.ts'
import { Store } from './store.ts'
import { explainSupabaseError, getSupabase, supabaseConfig } from './supabase.ts'
import { takeTopicLink } from './topicLink.ts'

const PROFILE_PUSH_DELAY_MS = 600
/** How long a reset waits for the server before it erases the device anyway. */
const RESET_PATIENCE_MS = 4_000

export type AppScreen =
  | { name: 'setup'; problem: string }
  | { name: 'terms'; busy: boolean; error: string | null }
  | { name: 'starting'; error: string | null }
  | { name: 'main'; userId: string; engine: MatchmakingEngine; social: SocialStore }

export type OpenedChat = { kind: 'dm' | 'past'; session: ChatSession }

export type AppState = {
  screen: AppScreen
  profile: DeviceProfile
  /** The random chat, active or just ended. It keeps running behind an opened chat. */
  random: ChatSession | null
  /** A friend DM or a past chat, shown on top. */
  opened: OpenedChat | null
  /** Tags that came with a vibe link, until the banner is closed. */
  linkedTags: readonly string[]
  /**
   * Searching for tonight's topic. It belongs to this search and the ones that follow it, and
   * not to the profile, so it never takes the place of an interest or shows up the next day.
   */
  tonight: boolean
  /** The human check is on screen. The search starts once it is passed. */
  humanCheck: boolean
}

function describeStartupError(error: unknown): string {
  if (error instanceof BootstrapError) return explainSupabaseError(error.message, error.code)
  return error instanceof Error ? error.message : String(error)
}

function toSearchPreferences({ profile, tonight }: AppState): SearchPreferences {
  const interests = getActiveInterests(profile)
  return {
    gender: profile.gender,
    // The choice is kept for the next time there is Premium. The database checks this too.
    seeking: premium.active ? profile.seekingGender : 'any',
    region: profile.region,
    interests: tonight ? [TONIGHT_TAG, ...interests] : interests,
  }
}

/** Saved at once, so the tags also survive the terms gate and a reload there. */
function applyTopicLink(): readonly string[] {
  const tags = takeTopicLink()
  if (tags.length > 0) {
    const { interests, pausedInterests } = loadProfile()
    saveProfile({
      // First, so that they are kept when the list is already full.
      interests: [...tags, ...interests],
      pausedInterests: pausedInterests.filter((tag) => !tags.includes(tag)),
    })
  }
  return tags
}

class AppFlow extends Store<AppState> {
  #device: DeviceSession | null = null
  #engine: MatchmakingEngine | null = null
  #social: SocialStore | null = null
  #started = false
  #starting = false
  #pushTimer: ReturnType<typeof setTimeout> | undefined
  /** The app was opened by tapping an alert. */
  #tapped: AlertTarget | null
  /** Tells this user's other tabs that the device was reset. */
  #tabs: BroadcastChannel | null = null

  constructor() {
    takeInviteLink()
    const alert = takeAlertLink()
    const linkedTags = applyTopicLink()
    super({
      screen: { name: 'starting', error: null },
      profile: loadProfile(),
      random: null,
      opened: null,
      linkedTags,
      tonight: false,
      humanCheck: false,
    })
    this.#tapped = alert
    onAlertTapped((target) => void this.#openAlert(target))
  }

  #patch(patch: Partial<AppState>): void {
    this.setState({ ...this.getSnapshot(), ...patch })
  }

  /** Call once on page load. Later calls do nothing. */
  start(): void {
    if (this.#started) return
    this.#started = true
    if (!supabaseConfig.ok) {
      this.#patch({ screen: { name: 'setup', problem: supabaseConfig.problem } })
      return
    }
    this.#tabs = new BroadcastChannel(`${STORAGE_NAMESPACE}:tabs`)
    this.#tabs.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data === 'reset') window.location.reload()
    }
    window.addEventListener('online', () => {
      const { screen } = this.getSnapshot()
      if (screen.name === 'starting' && screen.error) void this.retryStart()
    })
    if (this.getSnapshot().profile.termsAccepted) void this.#connect()
    else this.#patch({ screen: { name: 'terms', busy: false, error: null } })
  }

  async acceptTerms(): Promise<void> {
    this.#patch({ profile: setTermsAccepted(true), screen: { name: 'terms', busy: true, error: null } })
    await this.#connect()
  }

  retryStart(): Promise<void> {
    this.#patch({ screen: { name: 'starting', error: null } })
    return this.#connect()
  }

  /** Signs in, then returns to the active chat however old it is, or opens the lobby. */
  async #connect(): Promise<void> {
    if (this.#starting) return
    this.#starting = true
    try {
      const device = await bootstrapDeviceSession()
      const [activeChat] = await Promise.all([
        findActiveRandomChat(device.userId),
        standing.load(),
        premium.start(),
      ])
      const engine = new MatchmakingEngine(device.userId, (chatId) => this.#enterRandom(chatId))
      const social = new SocialStore(device, {
        onAccepted: (link) => this.#onAccepted(link),
        onRequest: (link) => this.#onRequest(link),
        onMessage: (link, preview, onScreen) => this.#onFriendMessage(link, preview, onScreen),
      })
      this.#device = device
      this.#engine = engine
      this.#social = social
      social.start()
      engine.subscribe(() => this.#explainRefusal(engine))
      let hadPremium = premium.active
      premium.subscribe(() => {
        if (premium.active === hadPremium) return
        hadPremium = premium.active
        engine.updateQueuePreferences(toSearchPreferences(this.getSnapshot()))
      })
      this.#patch({
        // The server decides names, so its version is the one to show.
        profile: saveProfile({ alias: device.userRow.alias, username: device.userRow.username }),
        screen: { name: 'main', userId: device.userId, engine, social },
      })
      if (activeChat) this.#enterRandom(activeChat.id)
      void alerts.resume()
      void alerts.clear()
      if (this.#tapped) void this.#openAlert(this.#tapped)
      this.#tapped = null
    } catch (error) {
      const message = describeStartupError(error)
      this.#patch({
        screen:
          this.getSnapshot().screen.name === 'terms'
            ? { name: 'terms', busy: false, error: message }
            : { name: 'starting', error: message },
      })
    } finally {
      this.#starting = false
    }
  }

  // --- lobby --------------------------------------------------------------------

  readonly changeProfile = (patch: ProfilePatch): void => {
    const profile = saveProfile(patch)
    this.#patch({ profile })
    // Does nothing unless a search is running.
    this.#engine?.updateQueuePreferences(toSearchPreferences(this.getSnapshot()))
    clearTimeout(this.#pushTimer)
    // A choice about privacy does not wait.
    if (patch.interestsVisibleTo) this.#pushProfile()
    else this.#pushTimer = setTimeout(() => this.#pushProfile(), PROFILE_PUSH_DELAY_MS)
  }

  #pushProfile(): void {
    clearTimeout(this.#pushTimer)
    if (!this.#device) return
    pushProfile(this.#device.userId, this.getSnapshot().profile).catch((error: unknown) => {
      // Sent again with the next edit, search or page load.
      console.warn('Could not save the profile yet.', error)
    })
  }

  /** Throws with a message for the user, and then nothing has changed. */
  readonly changeName = async (alias: string, username: string): Promise<void> => {
    this.#patch({ profile: saveProfile(await changeName(alias, username)) })
  }

  readonly dismissLinkedTags = (): void => this.#patch({ linkedTags: [] })

  readonly search = (): void => {
    this.#patch({ tonight: false })
    this.#search()
  }

  /** Everybody who comes this way shares one tag, so they find each other first. */
  readonly searchTonight = (): void => {
    this.#patch({ tonight: true })
    this.#search()
  }

  /** The search goes on without the topic, at the same place in the queue. */
  readonly dropTonight = (): void => {
    this.#patch({ tonight: false })
    this.#engine?.updateQueuePreferences(toSearchPreferences(this.getSnapshot()))
  }

  #search(): void {
    if (!standing.getSnapshot().human) {
      this.#patch({ humanCheck: true })
      return
    }
    this.#pushProfile()
    this.#engine?.start(toSearchPreferences(this.getSnapshot()))
  }

  readonly passHumanCheck = (): void => {
    this.#patch({ humanCheck: false })
    this.#search()
  }

  readonly closeHumanCheck = (): void => this.#patch({ humanCheck: false })

  /** The database can refuse a search for reasons that have a screen of their own. */
  #explainRefusal(engine: MatchmakingEngine): void {
    const state = engine.getSnapshot()
    if (state.phase !== 'failed') return
    if (state.code === 'AC001') this.#patch({ humanCheck: true })
    else if (state.code === 'AC002') void standing.refresh()
    else return
    engine.clearFailure()
  }

  readonly cancelSearch = (): void => {
    void this.#engine?.leaveQueue()
  }

  // --- random chat ----------------------------------------------------------------

  #enterRandom(chatId: string): void {
    const { random } = this.getSnapshot()
    // The RPC result and the Realtime event can both announce the same match.
    if (!this.#device || random?.chatId === chatId) return
    random?.dispose()
    const session = new ChatSession(chatId, this.#device)
    this.#watchRandom(session)
    session.start()
    this.#patch({ random: session })
    if (this.getSnapshot().opened || document.hidden) playCue('match')
  }

  #watchRandom(session: ChatSession): void {
    let lastSeen: string | undefined
    let loaded = false
    const unsubscribe = session.subscribe(() => {
      if (this.getSnapshot().random !== session) {
        unsubscribe()
        return
      }
      const { chatType, messages, historyLoaded, status } = session.getSnapshot()
      if (chatType === 'friend_dm' && status === 'active') {
        unsubscribe()
        this.#upgradeInPlace(session)
        return
      }
      if (status === 'ended') {
        unsubscribe()
        void this.#social?.refreshRecent()
        void standing.refresh() // It may have ended because of a ban.
        void premium.refresh()
        return
      }
      const last = messages.at(-1)
      const isNews = loaded && last && last.id !== lastSeen && !last.mine
      lastSeen = last?.id
      loaded = historyLoaded
      if (!isNews) return
      const { opened } = this.getSnapshot()
      playCue(opened || document.hidden ? 'message' : 'here')
      const { partner } = session.getSnapshot()
      if (opened && partner) {
        banners.show({ kind: 'message', person: partner, text: describeContent(last.content), open: this.closeOpened })
      }
    })
  }

  /** The random chat on screen has just become a friend DM. Same session, same messages. */
  #upgradeInPlace(session: ChatSession): void {
    const { opened } = this.getSnapshot()
    if (opened) {
      session.dispose() // Another chat is in front. This one is now in the friends list.
      this.#patch({ random: null })
      return
    }
    this.#patch({ random: null, opened: { kind: 'dm', session } })
  }

  /** Only for a chat that has already ended. Leaving this screen never ends one. */
  readonly backToLobby = (): void => {
    this.getSnapshot().random?.dispose()
    this.#patch({ random: null })
    void this.#social?.refreshRecent()
  }

  readonly findNext = (): void => {
    this.backToLobby()
    this.#search()
  }

  // --- friend DMs and past chats ------------------------------------------------------

  #open(kind: OpenedChat['kind'], chatId: string): void {
    const { opened } = this.getSnapshot()
    if (!this.#device || (opened?.session.chatId === chatId && opened.kind === kind)) return
    opened?.session.dispose()
    const session = new ChatSession(chatId, this.#device)
    session.start()
    this.#patch({ opened: { kind, session } })
  }

  readonly openFriend = (chatId: string): void => this.#open('dm', chatId)

  readonly openPast = (chatId: string): void => this.#open('past', chatId)

  /** Back to the random chat, the search or the lobby, whichever is underneath. */
  readonly closeOpened = (): void => {
    this.getSnapshot().opened?.session.dispose()
    this.#patch({ opened: null })
  }

  /** After a block or a removal from the list: that person's chat leaves the screen. */
  readonly leaveChatsWith = (personId: string): void => {
    const { opened, random } = this.getSnapshot()
    if (opened?.session.getSnapshot().partner?.id === personId) this.closeOpened()
    if (random?.getSnapshot().partner?.id === personId) this.backToLobby()
  }

  /** Asks, or accepts if they asked first. Throws with a message for the user. */
  readonly addFriend = async (chatId: string): Promise<void> => {
    if (await this.#social?.sendRequest(chatId)) this.#showAsFriend(chatId)
  }

  /** Returns the id of the DM. If that chat is on screen, it is upgraded there. */
  readonly acceptRequest = async (linkId: string): Promise<string | null> => {
    if (!this.#social) return null
    const chatId = await this.#social.accept(linkId)
    this.#showAsFriend(chatId)
    void this.#social.refreshRecent()
    return chatId
  }

  /** Returns false when the chat is not on screen. */
  #showAsFriend(chatId: string): boolean {
    const { random, opened } = this.getSnapshot()
    if (opened?.session.chatId === chatId) {
      if (opened.kind === 'dm') return true
      // A past chat is read-only and no longer listening, so open it again as a live DM.
      this.#open('dm', chatId)
      return true
    }
    if (random?.chatId !== chatId) return false
    if (random.getSnapshot().status === 'active') {
      void random.refresh() // Sees the new chat type and upgrades in place.
      return !opened
    }
    random.dispose()
    this.#patch({ random: null })
    if (opened) return false
    this.#open('dm', chatId)
    return true
  }

  #onAccepted(link: FriendLink): void {
    playCue('friend')
    const { dmChatId, person } = link
    if (!dmChatId || this.#showAsFriend(dmChatId)) return
    void this.#social?.refreshRecent()
    banners.show({
      kind: 'accepted',
      person,
      text: 'accepted your friend request',
      open: () => this.openFriend(dmChatId),
    })
  }

  /** Somebody tapped an alert of the system. */
  async #openAlert({ kind, chatId }: AlertTarget): Promise<void> {
    const social = this.#social
    if (!social) return
    if (this.getSnapshot().random?.chatId === chatId && kind !== 'request') {
      this.closeOpened()
      return
    }
    await social.refresh()
    const links = [...social.getSnapshot().links.values()]
    const friend = links.find((link) => link.dmChatId === chatId)
    const request = links.find((link) => link.originChatId === chatId && link.status === 'incoming')
    if (friend) this.openFriend(chatId)
    else if (request) banners.show({ kind: 'request', person: request.person, text: 'wants to be friends', open: null })
  }

  #onFriendMessage(link: FriendLink, preview: string, onScreen: boolean): void {
    playCue(onScreen ? 'here' : 'message')
    const { dmChatId, person } = link
    // Coming back to a chat that is already open needs no banner about it.
    if (!dmChatId || this.getSnapshot().opened?.session.chatId === dmChatId) return
    banners.show({ kind: 'message', person, text: preview, open: () => this.openFriend(dmChatId) })
  }

  /** The request itself, if the chat with this person is on screen. Otherwise it is under the bell. */
  readonly isWith = (personId: string): boolean => {
    const { random, opened } = this.getSnapshot()
    return (opened?.session ?? random)?.getSnapshot().partner?.id === personId
  }

  #onRequest(link: FriendLink): void {
    playCue('friend')
    banners.show({ kind: 'request', person: link.person, text: 'wants to be friends', open: null })
  }

  // --- reset ------------------------------------------------------------------------

  /**
   * Erases this device and starts over at the terms gate. The random chat is ended first:
   * its key is about to be destroyed, and the partner would wait for an answer forever.
   */
  async resetDevice(): Promise<void> {
    const { random, opened } = this.getSnapshot()
    clearTimeout(this.#pushTimer)
    const goodbyes: Promise<unknown>[] = []
    if (this.#engine) goodbyes.push(this.#engine.leaveQueue())
    if (random?.getSnapshot().status === 'active' && this.#device) {
      goodbyes.push(skipCurrentChat(random.chatId, this.#device.userId))
    }
    await Promise.race([
      Promise.allSettled(goodbyes),
      new Promise((resolve) => setTimeout(resolve, RESET_PATIENCE_MS)),
    ])
    random?.dispose()
    opened?.session.dispose()
    this.#social?.stop()
    await alerts.turnOff()
    if (this.#device) {
      const { auth } = getSupabase()
      const { error } = await auth.signOut()
      if (error) await auth.signOut({ scope: 'local' }) // Offline: forget the session here.
    }
    this.#tabs?.postMessage('reset')
    await eraseDeviceData()
    window.location.replace('/')
  }
}

export const appFlow = new AppFlow()
