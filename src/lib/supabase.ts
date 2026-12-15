import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.ts'
import { STORAGE_NAMESPACE } from './brand.ts'

export type AmazeSupabaseClient = SupabaseClient<Database>

export type SupabaseConfigStatus =
  | { ok: true; host: string; keyKind: 'publishable' | 'legacy' }
  | { ok: false; problem: string }

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const key = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim()

/** True for keys that bypass RLS and must never reach a browser. */
function isSecretKey(candidate: string): boolean {
  if (candidate.startsWith('sb_secret_')) return true
  const payload = candidate.split('.')[1]
  if (!payload) return false
  try {
    const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    return (
      typeof claims === 'object' &&
      claims !== null &&
      'role' in claims &&
      claims.role === 'service_role'
    )
  } catch {
    return false
  }
}

function readConfigStatus(): SupabaseConfigStatus {
  if (!url && !key) {
    return { ok: false, problem: 'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are empty.' }
  }
  if (!url) return { ok: false, problem: 'VITE_SUPABASE_URL is empty.' }
  if (!key) return { ok: false, problem: 'VITE_SUPABASE_PUBLISHABLE_KEY is empty.' }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { ok: false, problem: 'VITE_SUPABASE_URL is not a valid URL.' }
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, problem: 'VITE_SUPABASE_URL must start with https://.' }
  }
  if (isSecretKey(key)) {
    return {
      ok: false,
      problem:
        'The configured key is a secret or service_role key. It bypasses all security rules, so replace it with the publishable key.',
    }
  }
  return {
    ok: true,
    host: parsed.host,
    keyKind: key.startsWith('sb_publishable_') ? 'publishable' : 'legacy',
  }
}

export const supabaseConfig: SupabaseConfigStatus = readConfigStatus()

export function isSupabaseConfigured(): boolean {
  return supabaseConfig.ok
}

/** Null until .env.local is filled in. Prefer getSupabase() outside of config checks. */
export const supabase: AmazeSupabaseClient | null = supabaseConfig.ok
  ? createClient<Database>(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: `${STORAGE_NAMESPACE}:auth`,
      },
    })
  : null

/** For the one request supabase-js cannot make: a keepalive fetch during pagehide. */
export const supabaseRest = { url: `${url.replace(/\/+$/, '')}/rest/v1`, apiKey: key }

export class SupabaseNotConfiguredError extends Error {
  override readonly name = 'SupabaseNotConfiguredError'
}

export function getSupabase(): AmazeSupabaseClient {
  if (!supabase) {
    throw new SupabaseNotConfiguredError(
      supabaseConfig.ok ? 'Supabase client is unavailable.' : supabaseConfig.problem,
    )
  }
  return supabase
}

/**
 * The message for a refused action. The functions in supabase/migration.sql raise 42501 and
 * 55000 with a sentence written for the user, so that is shown as it is.
 */
export function explainRpcError(error: { message: string; code: string }): string {
  const written = /^(42501|55000)$/.test(error.code) && !/permission denied|row-level/i.test(error.message)
  return written ? `${error.message}.` : explainSupabaseError(error.message, error.code || null)
}

const RUN_MIGRATION_HINT = 'Run supabase/migration.sql in the Supabase SQL Editor, then try again.'

/** Turns the common first-run setup mistakes into an instruction. */
export function explainSupabaseError(message: string, code: string | null): string {
  if (code === 'anonymous_provider_disabled') {
    return 'Anonymous sign-ins are turned off. In Supabase, open Authentication > Sign In / Providers and turn on "Allow anonymous sign-ins".'
  }
  if (code === 'captcha_failed') {
    return 'The human check failed. Try again. If it keeps failing, VITE_TURNSTILE_SITE_KEY and the secret key in Supabase do not belong together.'
  }
  if (code === 'over_request_rate_limit') {
    return 'Too many new visitors from this network right now. Wait a few minutes, then try again.'
  }
  if (code === 'PGRST205' || code === '42P01') return `The tables do not exist yet. ${RUN_MIGRATION_HINT}`
  if (code === '42703') return `The tables are from an older version. ${RUN_MIGRATION_HINT}`
  if (code === 'PGRST202') return `The database functions do not exist yet. ${RUN_MIGRATION_HINT}`
  if (code === 'AC001' || code === 'AC002') return `${message}.`
  if (code === 'P0002') return 'Your profile is missing on the server. Reload the page to create it again.'
  if (code === '42501') return `The database refused access (${message}). ${RUN_MIGRATION_HINT}`
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return 'Could not reach Supabase. Check VITE_SUPABASE_URL and your connection, and that the project is not paused.'
  }
  if (/invalid api key/i.test(message)) {
    return 'Supabase rejected the key. Copy the publishable key again from Project Settings > API Keys.'
  }
  return code ? `${message} (${code})` : message
}
