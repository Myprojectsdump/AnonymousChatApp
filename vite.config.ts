import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Big libraries that change rarely get their own files, so browsers can keep them cached. */
function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined
  if (/[\\/](framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion'
  if (/[\\/]@supabase[\\/]/.test(id)) return 'supabase'
  if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
  return undefined
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { output: { manualChunks } } },
})
