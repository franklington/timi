// Timi works offline. The page itself is asked for fresh each time it opens, so a new
// version shows at once; offline, or on a slow line (over 3 s), the copy kept here is used.
// The page's files have their version in their names, so they come from the cache at once.
// Nothing you write passes through here: it stays in this device's local storage.
const CACHE = 'timi-v3'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', '../icon.svg'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      if (req.mode === 'navigate') {
        const kept = c.match('./index.html')
        const fresh = fetch(req, { cache: 'no-cache' }).then((res) => {
          if (res.ok) c.put('./index.html', res.clone())
          return res
        })
        const slow = new Promise((ok) => setTimeout(ok, 3000)).then(() => kept)
        return Promise.race([fresh.catch(() => kept), slow.then((k) => k || fresh)])
      }
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok) c.put(req, res.clone())
      return res
    }),
  )
})
