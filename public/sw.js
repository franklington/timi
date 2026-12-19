// Timi works offline. Pages and files come from the cache at once and are refreshed in the
// background (stale-while-revalidate), so a new version shows on the next launch.
// Nothing you write passes through here: speeches stay in this device's local storage.
const CACHE = 'timi-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])))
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
      const key = req.mode === 'navigate' ? './index.html' : req
      const hit = await c.match(key)
      const net = fetch(req)
        .then((res) => {
          if (res.ok) c.put(key, res.clone())
          return res
        })
        .catch(() => hit)
      return hit || net
    }),
  )
})
