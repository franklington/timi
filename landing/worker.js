// timi.zawodsky.cc: Timi's landing page. The page is built with the app (landing/index.html)
// and published with it on GitHub Pages; this Worker shows it at the domain's root, with
// strict security headers. Nothing is stored here and nothing is logged.
// Build: npx esbuild landing/worker.js --bundle --format=esm

const ORIGIN = 'https://franklington.github.io/timi'
const FILES = new Set(['/icon.svg', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png'])

const SECURITY = {
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'interest-cohort=(), camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))

// The page's own small inline script (it follows the system's dark mode before first paint)
// is allowed by its hash, so no other inline script can run.
async function csp(html) {
  const hashes = []
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
    hashes.push(`'sha256-${b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])))}'`)
  return [
    "default-src 'none'",
    `script-src 'self' ${hashes.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export default {
  async fetch(req) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 })
    const { pathname } = new URL(req.url)
    if (pathname === '/app' || pathname === '/app/') return Response.redirect(`${ORIGIN}/`, 302)

    let target
    if (pathname === '/' || pathname === '/index.html') target = `${ORIGIN}/landing/`
    else if (/^\/assets\/[\w.-]+$/.test(pathname) || FILES.has(pathname)) target = ORIGIN + pathname
    else if (pathname === '/favicon.ico') target = `${ORIGIN}/icon.svg`
    else return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...SECURITY } })

    const res = await fetch(target, { cf: { cacheTtl: 300, cacheEverything: true } })
    if (!res.ok) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...SECURITY } })
    const headers = new Headers({ ...SECURITY, 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' })
    // Built assets carry a hash in their name, so they can be kept for long.
    headers.set('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=300')
    if (pathname === '/' || pathname === '/index.html') {
      const html = await res.text()
      headers.set('Content-Security-Policy', await csp(html))
      return new Response(req.method === 'HEAD' ? null : html, { headers })
    }
    return new Response(req.method === 'HEAD' ? null : res.body, { headers })
  },
}
