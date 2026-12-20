import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// base './': the build runs from any folder.
export default defineConfig({
  base: './',
  // Two pages from the same parts: the landing page at the root, and the app in app/.
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { landing: 'index.html', app: 'app/index.html', faq: 'faq/index.html' } },
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
