/**
 * Amaze Chat: alerts on a closed app (Web Push).
 *
 * The database calls this when somebody gets a message or a friend request. It looks up where
 * that person wants alerts, and sends one to each place. It only ever knows who wrote.
 *
 * Setup: in Supabase, create an Edge Function with the name "push", paste this file, deploy it,
 * and turn off "Verify JWT" for it. The function checks its callers itself. There are no keys to
 * enter: the first person who switches alerts on makes it create its own.
 */

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}

type Bytes = Uint8Array<ArrayBuffer>
type Subscription = { endpoint: string; p256dh: string; auth: string }
type Loaded = { public_key: string; private_key: JsonWebKey; subscriptions: Subscription[] }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
}
/** How long a phone that is switched off can still get it. */
const KEEP_SECONDS = 3 * 24 * 60 * 60
const RECORD_SIZE = 4096

const projectUrl = Deno.env.get('SUPABASE_URL') ?? ''

function serverKey(): string {
  const classic = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (classic) return classic
  const keys: Record<string, string> = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  return keys.default ?? Object.values(keys)[0] ?? ''
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const key = serverKey()
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  // The newer secret keys are not JWTs and only belong into the apikey header.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
  })
  if (!response.ok) throw new Error(`${name} answered with ${response.status}: ${await response.text()}`)
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

const utf8 = (text: string): Bytes => new TextEncoder().encode(text)

function join(...parts: Bytes[]): Bytes {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

function toBase64Url(bytes: Bytes): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Bytes {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
}

async function createKeys(): Promise<{ publicKey: string; privateKey: JsonWebKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}

/** Proves to the push service that the alert comes from this app (RFC 8292). */
async function signFor(endpoint: string, { public_key, private_key }: Loaded): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', private_key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = (value: unknown) => toBase64Url(utf8(JSON.stringify(value)))
  const content = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: projectUrl,
  })}`
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(content))
  return `vapid t=${content}.${toBase64Url(new Uint8Array(signature))}, k=${public_key}`
}

async function derive(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/** Only the browser that gets it can open it, and not the push service (RFC 8291). */
async function encryptFor({ p256dh, auth }: Subscription, text: string): Promise<Bytes> {
  const theirKey = fromBase64Url(p256dh)
  const curve = { name: 'ECDH', namedCurve: 'P-256' }
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits'])
  const ourKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: await crypto.subtle.importKey('raw', theirKey, curve, false, []) },
      pair.privateKey,
      256,
    ),
  )
  const secret = await derive(shared, fromBase64Url(auth), join(utf8('WebPush: info\0'), theirKey, ourKey), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await derive(secret, salt, utf8('Content-Encoding: aes128gcm\0'), 16)
  const iv = await derive(secret, salt, utf8('Content-Encoding: nonce\0'), 12)
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
    join(utf8(text), new Uint8Array([2])), // 2 marks the last record.
  )
  const header = new Uint8Array(21)
  header.set(salt)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = ourKey.length
  return join(header, ourKey, new Uint8Array(sealed))
}

async function send(subscription: Subscription, loaded: Loaded, text: string, topic: string | null): Promise<void> {
  const headers: Record<string, string> = {
    Authorization: await signFor(subscription.endpoint, loaded),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(KEEP_SECONDS),
    Urgency: 'high',
  }
  // While a phone is off, a newer alert from the same chat replaces the older one.
  if (topic) headers.Topic = topic
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers,
    body: await encryptFor(subscription, text),
  })
  // Alerts were switched off in the browser, or the app was removed.
  if (response.status === 404 || response.status === 410) {
    await rpc('push_drop', { p_endpoint: subscription.endpoint })
  } else if (!response.ok) {
    console.warn(`The push service answered with ${response.status}: ${(await response.text()).slice(0, 200)}`)
  }
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

async function handle(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'Use POST.' })
  const body: Record<string, unknown> = await request.json().catch(() => ({}))

  // Anyone may ask for this. It changes nothing after the first time, and the key is public.
  if (body.action === 'setup') {
    const { publicKey, privateKey } = await createKeys()
    const key = await rpc('push_setup', {
      p_url: `${projectUrl}/functions/v1/push`,
      p_public_key: publicKey,
      p_private_key: privateKey,
    })
    return reply(200, { key })
  }

  const loaded = (await rpc('push_load', {
    p_secret: request.headers.get('x-push-secret') ?? '',
    p_user_id: body.user,
  })) as Loaded | null
  if (!loaded) return reply(401, { error: 'Only the database may send alerts.' })

  const text = JSON.stringify({ kind: body.kind, name: body.name, chat: body.chat })
  const topic = body.kind === 'message' && typeof body.chat === 'string' ? body.chat.replaceAll('-', '') : null
  const results = await Promise.allSettled(
    loaded.subscriptions.map((subscription) => send(subscription, loaded, text, topic)),
  )
  for (const result of results) if (result.status === 'rejected') console.warn(String(result.reason))
  return reply(200, { sent: results.length })
}

Deno.serve(async (request) => {
  try {
    return await handle(request)
  } catch (error) {
    console.error(error)
    return reply(500, { error: 'Something went wrong.' })
  }
})
