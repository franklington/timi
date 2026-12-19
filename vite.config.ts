import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// base './' lets the same build run from https://<user>.github.io/timi/ or any other folder.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
