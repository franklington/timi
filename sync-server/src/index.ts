// Timi's sync mailbox. It keeps sealed boxes and hands them back; it never sees what is inside.
//
// Everything is encrypted on the devices before it gets here (AES-GCM, with a key that only
// travels by QR code from device to device). What this server stores per mailbox:
//   - the encrypted bytes, padded to 4 KB steps so their size says little,
//   - a version number, so two devices writing at once cannot overwrite each other,
//   - SHA-256 of the mailbox's access token, so only devices holding the key can read or write.
//
// Routes
//   GET    /m/:id        → 200 bytes + ETag: version, or 404
//   PUT    /m/:id        If-Match: version (0 when new) → 200 + ETag, or 412 + ETag of the current one
//   DELETE /m/:id        → 204, the mailbox is gone for every device
//   PUT    /h/:hid/:a|b|c  a pairing handoff slot: ≤ 4 KB, written once, gone after 2 minutes
//   GET    /h/:hid/:a|b|c  → 200 bytes, once: reading it empties it; or 404
// Mailbox routes need `Authorization: Bearer <token>`.

import { DurableObject } from 'cloudflare:workers'

interface Env {
  BOX: DurableObjectNamespace<Mailbox>
  /** Comma separated extra origins allowed to call (local testing). */
  ORIGINS?: string
  /** Requests per address and minute: enough for any person's devices, too few to flood it. */
  LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> }
}

const MAX_BOX = 1_500_000
const MAX_HANDOFF = 4096
const HANDOFF_LIFE = 2 * 60e3
const ALLOWED = ['https://timi.zawodsky.cc', 'http://localhost:4173', 'http://localhost:5173', 'http://127.0.0.1:4173']

const cors = (origin: string | null, env: Env) => {
  const ok = origin && (ALLOWED.includes(origin) || (env.ORIGINS || '').split(',').includes(origin))
  return {
    ...(ok ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, If-Match, Content-Type',
    'Access-Control-Expose-Headers': 'ETag',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const head = cors(req.headers.get('Origin'), env)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head })
    const url = new URL(req.url)
    let name: string | null = null
    let m = url.pathname.match(/^\/m\/([0-9a-f]{32})$/)
    if (m) name = 'm:' + m[1]
    else if ((m = url.pathname.match(/^\/h\/([0-9a-f]{32})\/[abc]$/))) name = 'h:' + m[1]
    let res: Response
    const ip = req.headers.get('CF-Connecting-IP') || ''
    if (name && env.LIMIT && !(await env.LIMIT.limit({ key: ip })).success) res = new Response('Slow down\n', { status: 429, headers: { 'Retry-After': '60' } })
    else if (!name) res = new Response(url.pathname === '/' ? 'Timi sync: sealed boxes only.\n' : 'Not found\n', { status: url.pathname === '/' ? 200 : 404 })
    else {
      const len = Number(req.headers.get('Content-Length') || 0)
      if (len > MAX_BOX) res = new Response('Too large\n', { status: 413 })
      else res = await env.BOX.get(env.BOX.idFromName(name)).fetch(req)
    }
    const out = new Response(res.body, res)
    for (const [k, v] of Object.entries(head)) out.headers.set(k, v)
    out.headers.set('Cache-Control', 'no-store')
    return out
  },
}

const sha = async (s: string) => {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compares in constant time, so the hash cannot be guessed byte by byte. */
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false
  let x = 0
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return x === 0
}

export class Mailbox extends DurableObject<Env> {
  sql = this.ctx.storage.sql

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql.exec('CREATE TABLE IF NOT EXISTS box (k TEXT PRIMARY KEY, v INTEGER, auth TEXT, at INTEGER, data BLOB)')
  }

  row(k: string) {
    const r = this.sql.exec<{ v: number; auth: string; at: number; data: ArrayBuffer }>('SELECT v, auth, at, data FROM box WHERE k = ?', k).toArray()
    return r[0]
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)
    return url.pathname.startsWith('/h/') ? this.handoff(req, url.pathname.slice(-1)) : this.mailbox(req)
  }

  async mailbox(req: Request) {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
    if (token.length < 32) return new Response('Unauthorized\n', { status: 401 })
    const hash = await sha(token)
    const cur = this.row('box')
    if (cur && !same(cur.auth, hash)) return new Response('Forbidden\n', { status: 403 })

    if (req.method === 'GET') {
      if (!cur) return new Response('No mailbox\n', { status: 404 })
      return new Response(cur.data, { headers: { ETag: `"${cur.v}"`, 'Content-Type': 'application/octet-stream' } })
    }
    if (req.method === 'DELETE') {
      this.sql.exec('DELETE FROM box')
      return new Response(null, { status: 204 })
    }
    if (req.method === 'PUT') {
      const want = Number((req.headers.get('If-Match') || '').replace(/"/g, ''))
      const have = cur ? cur.v : 0
      if (!Number.isInteger(want) || want !== have) return new Response('Changed meanwhile\n', { status: 412, headers: { ETag: `"${have}"` } })
      const data = await req.arrayBuffer()
      if (data.byteLength > MAX_BOX) return new Response('Too large\n', { status: 413 })
      const v = have + 1
      this.sql.exec('INSERT OR REPLACE INTO box (k, v, auth, at, data) VALUES (?, ?, ?, ?, ?)', 'box', v, hash, Date.now(), data)
      return new Response(null, { status: 200, headers: { ETag: `"${v}"` } })
    }
    return new Response('Method not allowed\n', { status: 405 })
  }

  async handoff(req: Request, slot: string) {
    const cur = this.row(slot)
    const live = cur && Date.now() - cur.at < HANDOFF_LIFE
    if (req.method === 'GET') {
      if (!live) return new Response('Not yet\n', { status: 404 })
      // Read once: whoever reads it first has it, and the other side notices it's gone.
      // The row stays as a marker (no data), so the slot can't be written again.
      this.sql.exec('UPDATE box SET data = NULL WHERE k = ?', slot)
      if (!cur.data) return new Response('Gone\n', { status: 410 })
      return new Response(cur.data, { headers: { 'Content-Type': 'application/octet-stream' } })
    }
    if (req.method === 'PUT') {
      if (live) return new Response('Already written\n', { status: 409 })
      const data = await req.arrayBuffer()
      if (data.byteLength > MAX_HANDOFF) return new Response('Too large\n', { status: 413 })
      this.sql.exec('INSERT OR REPLACE INTO box (k, v, auth, at, data) VALUES (?, 0, ?, ?, ?)', slot, '', Date.now(), data)
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + HANDOFF_LIFE)
      return new Response(null, { status: 201 })
    }
    return new Response('Method not allowed\n', { status: 405 })
  }

  async alarm() {
    this.sql.exec("DELETE FROM box WHERE k IN ('a', 'b', 'c') AND at <= ?", Date.now() - HANDOFF_LIFE)
    const left = this.sql.exec<{ at: number }>("SELECT MIN(at) AS at FROM box WHERE k IN ('a', 'b', 'c')").toArray()[0]
    if (left?.at) await this.ctx.storage.setAlarm(left.at + HANDOFF_LIFE)
  }
}
