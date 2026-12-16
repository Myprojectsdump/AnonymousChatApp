/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Legacy JWT-style anon key, used only when the publishable key is absent. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Cloudflare Turnstile site key. Optional; see src/lib/turnstile.ts. */
  readonly VITE_TURNSTILE_SITE_KEY?: string
  /** Public address of the site, such as https://example.com. See src/lib/brand.ts. */
  readonly VITE_SITE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
