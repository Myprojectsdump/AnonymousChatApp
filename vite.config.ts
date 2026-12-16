import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { DEFAULT_SITE_URL } from './src/lib/brand.ts'

/** Plain HTML pages for search engines. Each is a folder with an index.html, without any script. */
const LANDING_PAGES = ['anonymous-chat', 'strangers-chat', 'chitchat-alternative', 'encrypted-chat']

/** Big libraries that change rarely get their own files, so browsers can keep them cached. */
function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined
  if (/[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion'
  if (/[\\/]@supabase[\\/]/.test(id)) return 'supabase'
  if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
  return undefined
}

/** Puts the address from VITE_SITE_URL in place of the default one, wherever it is written out. */
function siteAddress(address: string): Plugin {
  const { origin } = new URL(address)
  const fill = (text: string) => text.replaceAll(DEFAULT_SITE_URL, origin)
  let outDir = ''
  return {
    name: 'site-address',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    transformIndexHtml: fill,
    async writeBundle() {
      for (const name of ['robots.txt', 'sitemap.xml']) {
        const file = resolve(outDir, name)
        await writeFile(file, fill(await readFile(file, 'utf8')))
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), siteAddress(loadEnv(mode, process.cwd()).VITE_SITE_URL || DEFAULT_SITE_URL)],
  build: {
    rollupOptions: {
      input: ['index.html', ...LANDING_PAGES.map((page) => `${page}/index.html`)],
      output: { manualChunks },
    },
  },
}))
