/** Installing the app: the service worker, and the browser's install prompt. */
import { STORAGE_NAMESPACE } from './brand.ts'
import { Store } from './store.ts'

const DISMISSED_KEY = `${STORAGE_NAMESPACE}:install-dismissed`

/** Chrome, Edge and Samsung Internet. TypeScript's DOM library does not describe it. */
type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState = {
  /** The browser is ready to show its install prompt. */
  available: boolean
  /** The lobby offer was closed. Settings still has the button. */
  dismissed: boolean
}

class InstallStore extends Store<InstallState> {
  #event: BeforeInstallPromptEvent | null = null

  constructor() {
    super({ available: false, dismissed: localStorage.getItem(DISMISSED_KEY) === 'yes' })
  }

  /** Call once, early: the browser may announce the prompt before the app has rendered. */
  listen(): void {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault() // The app shows its own, quieter button.
      this.#event = event as BeforeInstallPromptEvent
      this.setState({ ...this.getSnapshot(), available: true })
    })
    window.addEventListener('appinstalled', () => this.#used())
  }

  #used(): void {
    this.#event = null
    this.setState({ ...this.getSnapshot(), available: false })
  }

  readonly install = async (): Promise<void> => {
    const event = this.#event
    if (!event) return
    // An event works only once. The browser sends a new one if the user says no.
    this.#used()
    await event.prompt()
  }

  readonly dismiss = (): void => {
    localStorage.setItem(DISMISSED_KEY, 'yes')
    this.setState({ ...this.getSnapshot(), dismissed: true })
  }
}

export const installPrompt = new InstallStore()

export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
}

/** iPhones and iPads have no install prompt, only the Share menu. */
export function needsManualInstall(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && !isInstalled()
}

/** Production only, because it would serve outdated files during development. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      // The app works without it. It only opens more slowly and cannot start offline.
      console.warn('Could not set up offline support.', error)
    })
  })
}
