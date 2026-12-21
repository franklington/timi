// Timi works fully offline: the app, the landing page and the FAQ.
// Each build lists all its files here (scripts/sw.mjs fills in VERSION and FILES), and they are
// all saved on install, so every feature works offline from the first visit on, not only the
// ones already used. A new build means a new list: the browser sees the change and updates.
// Pages are asked for fresh each time they open, so a new version shows at once; offline, or on
// a slow line (over 3 s), the saved copy is used.
// Nothing you write passes through here: it stays in this device's local storage.
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = 'timi-' + VERSION

/** The page a navigation shows, or null for anything this site doesn't serve offline. */
const page = (p) => (p.startsWith('/app') ? '/app/' : p.startsWith('/faq') ? '/faq/' : p === '/' || p === '/index.html' ? '/' : null)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  // The films stream in ranges; they're for the landing page online only.
  if (url.pathname.startsWith('/videos/')) return
  if (req.mode === 'navigate') {
    const key = page(url.pathname)
    if (!key) return
    e.respondWith(
      caches.open(CACHE).then((c) => {
        const kept = c.match(key)
        const fresh = fetch(req, { cache: 'no-cache' }).then((res) => {
          if (res.ok && res.type === 'basic' && !res.redirected) c.put(key, res.clone())
          return res
        })
        const slow = new Promise((ok) => setTimeout(ok, 3000)).then(() => kept)
        return Promise.race([fresh.catch(() => kept.then((k) => k || Response.error())), slow.then((k) => k || fresh)])
      }),
    )
    return
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic' && url.pathname.startsWith('/assets/')) caches.open(CACHE).then((c) => c.put(req, res.clone()))
          return res
        }),
    ),
  )
})
