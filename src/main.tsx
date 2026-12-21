import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { sky } from './sky'
import { keepStorage } from './keep'

sky.start()
keepStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// The splash goes once the first screen is drawn. The very first time it stays a moment
// longer, so its bubbles finish arriving; after that it is barely there.
const splash = document.getElementById('splash')
if (splash) {
  const first = !localStorage.getItem('timi.splashed')
  localStorage.setItem('timi.splashed', '1')
  const since = Date.now() - ((window as unknown as { splashAt?: number }).splashAt ?? Date.now())
  const wait = Math.max(0, (first ? 1300 : 250) - since)
  requestAnimationFrame(() =>
    setTimeout(() => {
      splash.classList.add('out')
      document.documentElement.classList.remove('splashing')
      setTimeout(() => splash.remove(), 500)
    }, wait),
  )
}

// Offline and installable: only in the built site, so development always shows fresh code.
// The worker looks after the whole site (app, landing page, FAQ); an older one for the app alone goes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', async () => {
    const sw = navigator.serviceWorker
    for (const r of await sw.getRegistrations().catch(() => [])) if (new URL(r.scope).pathname !== '/') await r.unregister()
    await sw.register('./sw.js', { scope: '/' }).catch(() => sw.register('./sw.js').catch(() => {}))
  })
}
