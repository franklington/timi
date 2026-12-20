// Sync between a person's devices, end-to-end encrypted.
//
// Devices that sync share one secret: 32 random bytes that only ever travel inside a QR code
// (or the link in it) from one device to another, never to a server. From it each device
// derives the same three things:
//   - the mailbox's address on the relay,
//   - a token that lets it read and write that mailbox (the relay keeps only its hash),
//   - the AES-256-GCM key that seals the pieces before they leave the device.
// The relay holds one sealed box per mailbox: all pieces, compressed, padded, encrypted.
// Each device fetches it, opens it, joins it with its own pieces (see merge.ts), seals the result
// and puts it back, only if nobody else wrote in between (otherwise it starts over).
//
// Pairing: one device shows a code with a fresh pairing key P. The phone scans it. Both talk
// through a short-lived handoff slot on the relay, its address derived from P, its contents
// sealed with P, so the relay can neither read nor fake them. The scanning device puts the
// shared secret there (the one the showing device offered first, or its own), and the showing
// device takes it over.

import { store, type Doc } from './store'
import { merge, sameDocs } from './merge'
import { versions } from './versions'

// The relay only ever sees sealed boxes, so its address is no secret. A build can point elsewhere.
export const RELAY: string = (import.meta.env.VITE_SYNC_URL || 'https://timi-sync.zawodsky.cc').replace(/\/$/, '')
const CFG = 'timi.sync'
const BASE = 'timi.sync.base'
const te = new TextEncoder()
const td = new TextDecoder()

// ——— bytes ———

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream))
  return new Uint8Array(await out.arrayBuffer())
}

async function derive(secret: Uint8Array, salt: string) {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits', 'deriveKey'])
  const p = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: te.encode(salt), info: te.encode(info) })
  return {
    id: hex(await crypto.subtle.deriveBits(p('address'), base, 128)),
    token: b64u(new Uint8Array(await crypto.subtle.deriveBits(p('token'), base, 256))),
    key: await crypto.subtle.deriveKey(p('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  }
}

/** JSON → gzip → padded to 4 KB steps → AES-GCM, bound to `aad`. */
async function seal(key: CryptoKey, aad: string, value: unknown, step = 4096) {
  const z = await pipe(te.encode(JSON.stringify(value)), new CompressionStream('gzip'))
  const padded = new Uint8Array(Math.ceil((z.length + 4) / step) * step)
  new DataView(padded.buffer).setUint32(0, z.length)
  padded.set(z, 4)
  const iv = rand(12)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, key, padded))
  const out = new Uint8Array(1 + 12 + ct.length)
  out[0] = 1
  out.set(iv, 1)
  out.set(ct, 13)
  return out
}

async function unseal(key: CryptoKey, aad: string, data: Uint8Array): Promise<any> {
  if (data[0] !== 1) throw new Error('Unknown format')
  const padded = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(1, 13), additionalData: te.encode(aad) }, key, data.slice(13)))
  const n = new DataView(padded.buffer).getUint32(0)
  return JSON.parse(td.decode(await pipe(padded.slice(4, 4 + n), new DecompressionStream('gzip'))))
}

// ——— state ———

type Cfg = { s: string; joined?: boolean }
export type Status = 'off' | 'syncing' | 'ok' | 'offline' | 'error' | 'removed'

let cfg: Cfg | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(CFG) || 'null')
  } catch {
    return null
  }
})()
let status: Status = cfg ? 'syncing' : 'off'
let last = 0
let ver = 0
const listeners = new Set<() => void>()
const tell = (s: Status) => {
  status = s
  ver++
  listeners.forEach((l) => l())
}
const saveCfg = () => (cfg ? localStorage.setItem(CFG, JSON.stringify(cfg)) : localStorage.removeItem(CFG))
const loadBase = (): Doc[] | null => {
  try {
    return JSON.parse(localStorage.getItem(BASE) || 'null')
  } catch {
    return null
  }
}

let keys: Awaited<ReturnType<typeof derive>> | null = null
const box = async () => (keys ??= await derive(unb64u(cfg!.s), 'timi sync v1'))
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })

// ——— the loop ———

let running: Promise<void> | null = null
let again = false
let timer = 0

/** Set by the app: true while a fragment is being written or dragged, so nothing jumps under it. */
let busy = () => false

async function once(): Promise<void> {
  const k = await box()
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${RELAY}/m/${k.id}`, { headers: auth(k.token), cache: 'no-store' })
    let remote: Doc[] | null = null
    let v = 0
    if (res.ok) {
      v = Number((res.headers.get('ETag') || '0').replace(/\D/g, ''))
      remote = (await unseal(k.key, k.id, new Uint8Array(await res.arrayBuffer()))).docs
    } else if (res.status === 404) {
      if (cfg!.joined) {
        // The mailbox was emptied with "Remove all devices": this device is out. Its pieces stay.
        stop()
        tell('removed')
        return
      }
    } else throw new Error(`Relay said ${res.status}`)

    const mine = structuredClone(store.state.docs)
    const next = remote ? merge(loadBase(), mine, remote) : mine
    if (!sameDocs(next, mine)) {
      if (busy()) return later(3000)
      if (!sameDocs(store.state.docs, mine)) continue // changed while we fetched: start over
      versions.note(store.state.docs)
      store.replaceDocs(next)
      versions.note(next)
    }
    if (!remote || !sameDocs(next, remote)) {
      const put = await fetch(`${RELAY}/m/${k.id}`, {
        method: 'PUT',
        headers: { ...auth(k.token), 'If-Match': `"${v}"`, 'Content-Type': 'application/octet-stream' },
        body: (await seal(k.key, k.id, { t: 'timi', v: 1, docs: next })) as BodyInit,
      })
      if (put.status === 412) continue // another device wrote meanwhile
      if (!put.ok) throw new Error(`Relay said ${put.status}`)
    }
    localStorage.setItem(BASE, JSON.stringify(next))
    if (!cfg!.joined) {
      cfg!.joined = true
      saveCfg()
    }
    last = Date.now()
    tell('ok')
    return
  }
  later(2000)
}

function later(ms: number) {
  clearTimeout(timer)
  timer = window.setTimeout(() => void sync.now(), ms)
}

export const sync = {
  available: !!RELAY,
  get on() {
    return !!cfg
  },
  get status() {
    return status
  },
  get last() {
    return last
  },
  version: () => ver,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => void listeners.delete(l)
  },
  setBusy(f: () => boolean) {
    busy = f
  },
  async now(): Promise<void> {
    if (!cfg || !RELAY) return
    if (running) {
      again = true
      return running
    }
    if (!navigator.onLine) return tell('offline')
    if (status !== 'ok') tell('syncing')
    running = once()
      .catch((e) => {
        console.warn('Sync:', e)
        tell(navigator.onLine ? 'error' : 'offline')
        later(30000)
      })
      .finally(() => {
        running = null
        if (again) {
          again = false
          void sync.now()
        }
      })
    return running
  },
  /** Start syncing with this secret (base64url). A new mailbox means a fresh first merge. */
  join(secret: string) {
    if (cfg?.s === secret) return void sync.now()
    cfg = { s: secret }
    keys = null
    localStorage.removeItem(BASE)
    saveCfg()
    tell('syncing')
    void sync.now()
  },
  /** This device stops syncing; its pieces stay, the other devices go on. */
  leave() {
    stop()
    tell('off')
  },
  /** Empties the mailbox: every device stops syncing. This one carries on in a new mailbox. */
  async removeAll() {
    if (!cfg) return
    const k = await box()
    const res = await fetch(`${RELAY}/m/${k.id}`, { method: 'DELETE', headers: auth(k.token) })
    if (!res.ok && res.status !== 404) throw new Error(`Relay said ${res.status}`)
    stop()
    sync.join(b64u(rand(32)))
  },
}

function stop() {
  cfg = null
  keys = null
  clearTimeout(timer)
  localStorage.removeItem(BASE)
  saveCfg()
}

// ——— pairing ———

export type Pairing = { link: string; done: Promise<void>; cancel: () => void }

const pairKeys = (p: Uint8Array) => derive(p, 'timi pair v1')
const pairLink = (p: Uint8Array, offer: boolean) => `${location.origin}${location.pathname}#pair=${b64u(p)}${offer ? '1' : '0'}`

/** Shows a code: offers this device's secret if it has one, then waits for the scanning device. */
export function showCode(): Pairing {
  const p = rand(32)
  const offer = !!cfg
  let stopped = false
  const done = (async () => {
    const k = await pairKeys(p)
    if (offer) {
      const put = await fetch(`${RELAY}/h/${k.id}/a`, { method: 'PUT', body: (await seal(k.key, k.id + 'a', { s: cfg!.s }, 256)) as BodyInit })
      if (!put.ok) throw new Error(`Relay said ${put.status}`)
    }
    const until = Date.now() + 9.5 * 60e3
    while (!stopped && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 1500))
      if (stopped || document.hidden) continue
      const res = await fetch(`${RELAY}/h/${k.id}/b`, { cache: 'no-store' }).catch(() => null)
      if (!res?.ok) continue
      const { s } = await unseal(k.key, k.id + 'b', new Uint8Array(await res.arrayBuffer()))
      sync.join(s)
      return
    }
    throw new Error(stopped ? 'cancelled' : 'expired')
  })()
  return { link: pairLink(p, offer), done, cancel: () => (stopped = true) }
}

/** The pairing key in a scanned code or link, or null when it is not a Timi code. */
export function parsePair(text: string) {
  const m = text.match(/#pair=([A-Za-z0-9_-]{43})([01])/)
  return m ? { p: unb64u(m[1]), offer: m[2] === '1' } : null
}

/** This device scanned a code: join the other device's sync, or bring it into this one's. */
export async function answer(code: { p: Uint8Array; offer: boolean }) {
  const k = await pairKeys(code.p)
  let secret: string | null = null
  if (code.offer) {
    for (let i = 0; i < 10 && !secret; i++) {
      const res = await fetch(`${RELAY}/h/${k.id}/a`, { cache: 'no-store' })
      if (res.ok) secret = (await unseal(k.key, k.id + 'a', new Uint8Array(await res.arrayBuffer()))).s
      else if (res.status === 404) await new Promise((r) => setTimeout(r, 1000))
      else throw new Error(`Relay said ${res.status}`)
    }
    if (!secret) throw new Error('expired')
  } else secret = cfg?.s || b64u(rand(32))
  const put = await fetch(`${RELAY}/h/${k.id}/b`, { method: 'PUT', body: (await seal(k.key, k.id + 'b', { s: secret }, 256)) as BodyInit })
  if (!put.ok) throw new Error(put.status === 409 ? 'used' : `Relay said ${put.status}`)
  sync.join(secret!)
}

// ——— when to sync ———

if (RELAY) {
  let lastSent = ''
  let debounce = 0
  store.subscribe(() => {
    if (!cfg) return
    const now = JSON.stringify(store.state.docs)
    if (now === lastSent) return
    lastSent = now
    clearTimeout(debounce)
    debounce = window.setTimeout(() => void sync.now(), 1500)
  })
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sync.now())
  addEventListener('online', () => void sync.now())
  setInterval(() => document.visibilityState === 'visible' && void sync.now(), 15000)
  queueMicrotask(() => void sync.now())
}
