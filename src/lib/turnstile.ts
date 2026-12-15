/**
 * Cloudflare Turnstile, the CAPTCHA that Supabase can require for anonymous sign-ins.
 *
 * Off until VITE_TURNSTILE_SITE_KEY is set. The site key is public. The secret key belongs only
 * in Supabase (Authentication > Attack Protection), which is where the token is checked.
 */
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TIMEOUT_MS = 60_000

const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()

type TurnstileApi = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string
      theme: 'dark'
      appearance: 'interaction-only'
      callback: (token: string) => void
      'error-callback': () => void
      'timeout-callback': () => void
    },
  ): string
  remove(widgetId: string): void
}

let script: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  script ??= new Promise<TurnstileApi>((resolve, reject) => {
    const fail = () => {
      script = null // Lets "Try again" download it again.
      element.remove()
      reject(new Error('The human check could not be loaded. Allow challenges.cloudflare.com and try again.'))
    }
    const element = document.createElement('script')
    element.src = SCRIPT_URL
    element.async = true
    element.onerror = fail
    element.onload = () => {
      if ('turnstile' in window) resolve(window.turnstile as TurnstileApi)
      else fail()
    }
    document.head.append(element)
  })
  return script
}

/** A single-use token for one sign-in, or undefined when no CAPTCHA is configured. */
export async function getCaptchaToken(): Promise<string | undefined> {
  if (!siteKey) return undefined
  const turnstile = await loadTurnstile()

  const container = document.createElement('div')
  container.className = 'fixed inset-x-0 bottom-4 z-50 mx-auto w-fit'
  // Everything outside an open modal dialog is inert, so a visible challenge has to be inside.
  ;(document.querySelector('dialog[open]') ?? document.body).append(container)

  let widgetId: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('The human check did not finish. Try again.'))
      timer = setTimeout(fail, TIMEOUT_MS)
      widgetId = turnstile.render(container, {
        sitekey: siteKey,
        theme: 'dark',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
      })
    })
  } finally {
    clearTimeout(timer)
    if (widgetId !== undefined) turnstile.remove(widgetId)
    container.remove()
  }
}
