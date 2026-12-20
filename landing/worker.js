// timi.zawodsky.cc: Timi's landing page. One page and its icon, served as they are.
// Build: npx esbuild landing/worker.js --bundle --format=esm --loader:.html=text --loader:.svg=text
import html from './index.html'
import icon from './icon.svg'

const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'interest-cohort=()',
}

export default {
  fetch(req) {
    const { pathname } = new URL(req.url)
    if (pathname === '/' || pathname === '/index.html')
      return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', ...SECURITY } })
    if (pathname === '/icon.svg' || pathname === '/favicon.ico')
      return new Response(icon, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } })
    if (pathname === '/app' || pathname === '/app/') return Response.redirect('https://franklington.github.io/timi/', 302)
    return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } })
  },
}
