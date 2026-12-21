// Fills in dist/app/sw.js: every file the site needs offline, and a version made from their
// contents, so each build that changes anything is a new service worker.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const pages = ['/', '/app/', '/faq/']
const assets = readdirSync('dist/assets').map((f) => `/assets/${f}`)
const other = ['/app/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png']
const files = [...pages, ...assets, ...other]

const h = createHash('sha256')
for (const f of files) h.update(f).update(readFileSync('dist' + (f.endsWith('/') ? f + 'index.html' : f)))
const version = h.digest('hex').slice(0, 12)

const sw = readFileSync('dist/app/sw.js', 'utf8').replace("'__VERSION__'", `'${version}'`).replace('__FILES__', JSON.stringify(files))
writeFileSync('dist/app/sw.js', sw)
console.log(`dist/app/sw.js: ${files.length} files, version ${version}`)
