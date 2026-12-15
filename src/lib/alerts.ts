/**
 * Alerts from the system, with its own sound, while the app is closed or in the background.
 *
 * The browser gives this device an address at its push service. The database only keeps that
 * address. What is shown says who wrote and never what. See public/sw.js for the other end.
 */
import { STORAGE_NAMESPACE } from './brand.ts'
import { needsManualInstall } from './install.ts'
import { Store } from './store.ts'
import { getSupabase } from './supabase.ts'

const WANTED_KEY = `${STORAGE_NAMESPACE}:alerts`

/**
 * unsupported   this browser has no push
 * needs-install iPhones and iPads: only for apps on the Home Screen
 * blocked       refused in the browser, which only the user can undo there
 */
export type AlertStatus = 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'working' | 'on'
/** What a tapped alert is about. */
export type AlertTarget = { kind: string; chatId: string }

/** From the address the service worker opened. It is removed from the address bar. */
export function takeAlertLink(): AlertTarget | null {
  const url = new URL(window.location.href)
  const kind = url.searchParams.get('alert')
  const chatId = url.searchParams.get('chat')
  if (!kind || !chatId) return null
  url.searchParams.delete('alert')
  url.searchParams.delete('chat')
  window.history.replaceState(window.history.state, '', url)
  return { kind, chatId }
}

/** The same, while the app is open in the background. */
export function onAlertTapped(open: (target: AlertTarget) => void): void {
  navigator.serviceWorker?.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (typeof data !== 'object' || data === null || Reflect.get(data, 'type') !== 'open-alert') return
    const kind: unknown = Reflect.get(data, 'kind')
    const chatId: unknown = Reflect.get(data, 'chat')
    if (typeof kind === 'string' && typeof chatId === 'string') open({ kind, chatId })
  })
}

export type AlertState = { status: AlertStatus; problem: string | null }

function currentStatus(): AlertStatus {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return needsManualInstall() ? 'needs-install' : 'unsupported'
  }
  return Notification.permission === 'denied' ? 'blocked' : 'off'
}

async function loadKey(): Promise<string> {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('get_push_key')
  if (error) throw new Error('Run the newest supabase/migration.sql first, then try again.')
  if (data) return data
  // The very first time, the function creates its keys.
  const created = await supabase.functions.invoke<{ key?: string }>('push', { body: { action: 'setup' } })
  const key = created.data?.key
  if (!key) throw new Error('Alerts are not set up on the server yet.')
  return key
}

function toBase64Url(buffer: ArrayBuffer | null): string {
  const bytes = new Uint8Array(buffer ?? new ArrayBuffer(0))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

async function subscribe(): Promise<void> {
  const key = await loadKey()
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  let subscription = await pushManager.getSubscription()
  if (subscription && toBase64Url(subscription.options.applicationServerKey) !== key) {
    await subscription.unsubscribe() // From another project.
    subscription = null
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const { error } = await getSupabase().rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: toBase64Url(subscription.getKey('p256dh')),
    p_auth: toBase64Url(subscription.getKey('auth')),
  })
  if (error) throw new Error(error.message)
}

async function unsubscribe(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration()
  const subscription = await registration?.pushManager?.getSubscription()
  if (!subscription) return
  await getSupabase().rpc('forget_push_subscription', { p_endpoint: subscription.endpoint })
  await subscription.unsubscribe()
}

class AlertStore extends Store<AlertState> {
  constructor() {
    super({ status: currentStatus(), problem: null })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.clear()
    })
  }

  /** After signing in. Browsers change the address now and then, so it is saved again. */
  async resume(): Promise<void> {
    if (this.getSnapshot().status !== 'off' || Notification.permission !== 'granted') return
    if (localStorage.getItem(WANTED_KEY) !== 'on') return
    this.setState({ status: 'on', problem: null })
    try {
      await subscribe()
    } catch (cause) {
      console.warn('Alerts could not be renewed. The next visit tries again.', cause)
    }
  }

  /** Must come from a tap, because that is when browsers show their question. */
  readonly turnOn = async (): Promise<void> => {
    if (this.getSnapshot().status !== 'off') return
    this.setState({ status: 'working', problem: null })
    try {
      const answer = await Notification.requestPermission()
      if (answer !== 'granted') {
        this.setState({ status: currentStatus(), problem: null })
        return
      }
      await subscribe()
      localStorage.setItem(WANTED_KEY, 'on')
      this.setState({ status: 'on', problem: null })
    } catch (cause) {
      const problem = cause instanceof Error ? cause.message : String(cause)
      this.setState({ status: currentStatus(), problem: `Alerts could not be switched on. ${problem}` })
    }
  }

  readonly turnOff = async (): Promise<void> => {
    localStorage.removeItem(WANTED_KEY)
    this.setState({ status: currentStatus(), problem: null })
    await unsubscribe().catch((cause: unknown) => console.warn('The old address is still saved.', cause))
  }

  /** Whoever looks at the app has no need for the ones that are still waiting in the system. */
  async clear(): Promise<void> {
    const registration = await navigator.serviceWorker?.getRegistration()
    for (const shown of (await registration?.getNotifications?.()) ?? []) shown.close()
  }
}

export const alerts = new AlertStore()
