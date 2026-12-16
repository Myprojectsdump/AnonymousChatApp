/**
 * Keeps the app's own static files, so that it opens quickly and without a connection.
 *
 * Only GET requests to this website are handled. Supabase, Turnstile and MyMemory are on other
 * origins and never pass through here, so no message, key or session is ever cached.
 */
const CACHE = 'amazechat-shell-v2'
const PAGE = '/'
const STATIC_FILES = ['/favicon.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']

/** Vite puts a content hash into every file name below /assets/, so a file never changes. */
const isAsset = (url) => url.pathname.startsWith('/assets/')

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const page = await fetch(PAGE, { cache: 'no-store' })
      if (!page.ok) throw new Error(`The page answered with ${page.status}.`)
      const html = await page.clone().text()
      const assets = [...new Set(html.match(/\/assets\/[^"']+/g) ?? [])]
      await cache.addAll([...STATIC_FILES, ...assets])
      await cache.put(PAGE, page)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names.filter((name) => name.startsWith('amazechat-') && name !== CACHE).map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

/** The newest page while online, the last known one otherwise. */
async function openPage(request) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
      const [known, current] = await Promise.all([
        cache.match(PAGE).then((page) => page?.text()),
        response.clone().text(),
      ])
      if (known !== current) {
        // A new release has new file names, so the old files are no longer needed.
        const keys = await cache.keys()
        await Promise.all(keys.filter((key) => isAsset(new URL(key.url))).map((key) => cache.delete(key)))
        await cache.put(PAGE, response.clone())
      }
    }
    return response
  } catch (error) {
    const page = await cache.match(PAGE)
    if (page) return page
    throw error
  }
}

/** The pages about the app are not kept, and must never replace the app itself. */
async function openOther(request) {
  try {
    return await fetch(request)
  } catch (error) {
    const page = await (await caches.open(CACHE)).match(PAGE)
    if (page) return page
    throw error
  }
}

async function openAsset(request) {
  const cache = await caches.open(CACHE)
  const known = await cache.match(request)
  if (known) return known
  const response = await fetch(request)
  // Some hosts answer a missing file with the page itself.
  if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
    await cache.put(request, response.clone())
  }
  return response
}

async function openStaticFile(request) {
  try {
    return await fetch(request)
  } catch (error) {
    const known = await (await caches.open(CACHE)).match(request)
    if (known) return known
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(url.pathname === PAGE ? openPage(request) : openOther(request))
  else if (isAsset(url)) event.respondWith(openAsset(request))
  else if (STATIC_FILES.includes(url.pathname)) event.respondWith(openStaticFile(request))
})

// -----------------------------------------------------------------------------
// Alerts. The server knows who wrote but not what, so that is all they can say.
// -----------------------------------------------------------------------------

const ALERT_TEXT = {
  message: 'Sent you a message',
  request: 'Wants to be friends',
  accepted: 'Accepted your friend request',
}
/** Safari takes the permission away from apps that receive something and show nothing. */
const MUST_SHOW = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent)

async function showAlert({ kind, name, chat }) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const looking = windows.some((client) => client.visibilityState === 'visible')
  // The app has its own banner and sound.
  if (looking && !MUST_SHOW) return
  const tag = `${kind}:${chat}`
  await self.registration.showNotification(name || 'Amaze Chat', {
    body: ALERT_TEXT[kind] ?? 'Something new is waiting for you',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag, // One per chat, which makes its sound again for every new message.
    renotify: true,
    vibrate: [90, 50, 90],
    data: { kind, chat },
  })
  if (looking) for (const shown of await self.registration.getNotifications({ tag })) shown.close()
}

self.addEventListener('push', (event) => {
  let alert = {}
  try {
    alert = event.data?.json() ?? {}
  } catch {
    // Not from this app's server. A general alert is still shown.
  }
  event.waitUntil(showAlert(alert))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { kind, chat } = event.notification.data ?? {}
  event.waitUntil(
    (async () => {
      const [client] = await self.clients.matchAll({ type: 'window' })
      if (client) {
        client.postMessage({ type: 'open-alert', kind, chat })
        await client.focus()
      } else {
        await self.clients.openWindow(chat ? `/?alert=${kind}&chat=${chat}` : '/')
      }
    })(),
  )
})
