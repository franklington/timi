import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// base './' lets the same build run from https://<user>.github.io/timi/ or any other folder.
export default defineConfig({
  base: './',
  // Two pages: the app, and the landing page (landing/), which is built from the same parts.
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { app: 'index.html', landing: 'landing/index.html' } },
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
