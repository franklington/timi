// Writes dist/_headers: strict security headers for the site on Cloudflare.
// Each page's own inline scripts are allowed by their hash, so no other inline script can run.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const hashes = (file) =>
  [...readFileSync(file, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
    .join(' ')

const csp = (scripts, connect) =>
  [
    "default-src 'none'",
    `script-src 'self' ${scripts}`,
    // React and the glass kit set styles on elements.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    `connect-src ${connect}`,
    "manifest-src 'self'",
    "media-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')

// The app talks to its sync relay (sealed boxes only) and, if you switch the weather on, Open-Meteo.
const relay = process.env.VITE_SYNC_URL ? new URL(process.env.VITE_SYNC_URL).origin : 'https://timi-sync.zawodsky.cc'
const landing = csp(hashes('dist/index.html'), "'self'")
const faq = csp(hashes('dist/faq/index.html'), "'self'")
const app = csp(hashes('dist/app/index.html'), `'self' ${relay} https://api.open-meteo.com`)

writeFileSync(
  'dist/_headers',
  `/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(self), geolocation=(self), microphone=(), interest-cohort=()

/
  Content-Security-Policy: ${landing}
  Cache-Control: public, max-age=300

/faq/
  Content-Security-Policy: ${faq}
  Cache-Control: public, max-age=300

/app/
  Content-Security-Policy: ${app}
  Cache-Control: no-cache

/app/sw.js
  Cache-Control: no-cache
  Service-Worker-Allowed: /

/app/manifest.webmanifest
  Cache-Control: public, max-age=300

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/videos/*
  Cache-Control: public, max-age=604800
`,
)
console.log('dist/_headers written')
