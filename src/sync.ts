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
// Pairing: one device shows a code with a fresh pairing key P (a QR code, or 12 characters to
// type). The other device answers through short-lived handoff slots on the relay, their address
// derived from P, their contents sealed with P, so the relay can neither read nor fake them:
//   b  the answering device: its name and public key. It shows a 4-digit check.
//   a  the showing device, once the person confirmed that both show the same check: the secret,
//      sealed with a key from both devices' key pairs (ECDH), so even someone who saw the code
//      can't open it.
//   c  only when the showing device had no sync yet and the other did: that one's secret, the same way.
// Each slot can be read once and is gone after 2 minutes.
//
// Every device has its own key pair. The devices list each other in the sealed box, with their
// public keys. Removing one device moves everyone else to a new secret: the old box keeps only
// the new secret, sealed for each remaining device's key, and the removed device is left out.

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

// ——— this device ———

type Dev = { name: string; pub: JsonWebKey; seen: number }
type Me = { id: string; name: string; pub: JsonWebKey; priv: JsonWebKey }
const ME = 'timi.device'
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const

function guessName() {
  const u = navigator.userAgent
  const os = /iPad|Macintosh.*Mobile/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Device'
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) || /CriOS/.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : ''
  return br ? `${os} · ${br}` : os
}

let me: Me | null = null
async function myself(): Promise<Me> {
  if (me) return me
  try {
    me = JSON.parse(localStorage.getItem(ME) || 'null')
  } catch {}
  if (!me) {
    const kp = await crypto.subtle.generateKey(EC, true, ['deriveBits'])
    me = { id: b64u(rand(9)), name: guessName(), pub: await crypto.subtle.exportKey('jwk', kp.publicKey), priv: await crypto.subtle.exportKey('jwk', kp.privateKey) }
    localStorage.setItem(ME, JSON.stringify(me))
  }
  return me
}

/** A key only this device and the owner of `pub` can make. */
async function between(pub: JsonWebKey, salt: string) {
  const m = await myself()
  const priv = await crypto.subtle.importKey('jwk', m.priv, EC, false, ['deriveBits'])
  const other = await crypto.subtle.importKey('jwk', pub, EC, false, [])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, priv, 256))
  return (await derive(bits, salt)).key
}

// ——— state ———

/** `saved`: the person said they keep the recovery key for this secret somewhere safe. */
type Cfg = { s: string; joined?: boolean; saved?: boolean }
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
void myself()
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
/** True while this device writes itself out of the list before it stops. */
let leaving = false
let devices: Record<string, Dev> = {}

async function once(): Promise<void> {
  const k = await box()
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${RELAY}/m/${k.id}`, { headers: auth(k.token), cache: 'no-store' })
    let remote: Doc[] | null = null
    let remoteDevs: Record<string, Dev> = {}
    let v = 0
    if (res.ok) {
      v = Number((res.headers.get('ETag') || '0').replace(/\D/g, ''))
      const got = await unseal(k.key, k.id, new Uint8Array(await res.arrayBuffer()))
      if (got.moved) {
        // A device was removed and everyone else moved on. Was this one taken along?
        const m = await myself()
        const wrap = got.moved.to?.[m.id]
        if (wrap) {
          const key = await between(got.moved.by, 'timi move v1')
          const { s } = await unseal(key, 'move' + m.id, unb64u(wrap))
          cfg = { s, joined: true }
          keys = null
          saveCfg()
          continue
        }
        stop()
        tell('removed')
        return
      }
      remote = got.docs
      remoteDevs = got.devices || {}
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
    const m = await myself()
    const nextDevs: Record<string, Dev> = { ...remoteDevs }
    const mine0 = remoteDevs[m.id]
    if (leaving) delete nextDevs[m.id]
    // Say "I'm here" at most once an hour, so the box isn't rewritten every few seconds.
    else if (!mine0 || mine0.name !== m.name || Date.now() - mine0.seen > 3600e3) nextDevs[m.id] = { name: m.name, pub: m.pub, seen: Date.now() }
    const devsChanged = JSON.stringify(nextDevs) !== JSON.stringify(remoteDevs)
    if (!remote || !sameDocs(next, remote) || devsChanged) {
      const put = await fetch(`${RELAY}/m/${k.id}`, {
        method: 'PUT',
        headers: { ...auth(k.token), 'If-Match': `"${v}"`, 'Content-Type': 'application/octet-stream' },
        body: (await seal(k.key, k.id, { t: 'timi', v: 2, docs: next, devices: nextDevs })) as BodyInit,
      })
      if (put.status === 412) continue // another device wrote meanwhile
      if (!put.ok) throw new Error(`Relay said ${put.status}`)
    }
    localStorage.setItem(BASE, JSON.stringify(next))
    devices = nextDevs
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
  /** The devices in this sync, this one first. */
  get devices() {
    const id = me?.id
    return Object.entries(devices)
      .map(([k, d]) => ({ id: k, name: k === id && me ? me.name : d.name, seen: d.seen, me: k === id }))
      .sort((a, b) => Number(b.me) - Number(a.me) || b.seen - a.seen)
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
  async leave() {
    if (cfg && navigator.onLine) {
      leaving = true
      await sync.now().catch(() => {})
      leaving = false
    }
    stop()
    tell('off')
  },
  /** Backup on its own: starts a sync with only this device, restorable with the recovery key. */
  backup() {
    if (!cfg) sync.join(b64u(rand(32)))
  },
  /** The secret, written to be kept: 52 characters in groups of four. */
  get recoveryKey() {
    return cfg ? toKey(unb64u(cfg.s)) : ''
  },
  get keySaved() {
    return !!cfg?.saved
  },
  markSaved() {
    if (!cfg) return
    cfg.saved = true
    saveCfg()
    tell(status)
  },
  /** Brings back the pieces from the box of a recovery key. Fails if there is no such box. */
  async restore(text: string) {
    const bytes = fromKey(text)
    if (!bytes) throw new Error('format')
    const k = await derive(bytes, 'timi sync v1')
    const res = await fetch(`${RELAY}/m/${k.id}`, { headers: auth(k.token), cache: 'no-store' })
    if (res.status === 404 || res.status === 403) throw new Error('none')
    if (!res.ok) throw new Error(`Relay said ${res.status}`)
    // Is this an old key, from before a device was removed? Then the box only says where it went.
    if ((await unseal(k.key, k.id, new Uint8Array(await res.arrayBuffer()))).moved) throw new Error('old')
    cfg = { s: b64u(bytes), saved: true }
    keys = null
    localStorage.removeItem(BASE)
    saveCfg()
    tell('syncing')
    return sync.now()
  },
  /** Names this device in the list of the others. */
  async rename(name: string) {
    const m = await myself()
    m.name = name.trim().slice(0, 40) || guessName()
    localStorage.setItem(ME, JSON.stringify(m))
    ver++
    listeners.forEach((l) => l())
    return sync.now()
  },
  /** Takes one device out: everyone else moves to a new secret it never sees. */
  async remove(id: string) {
    if (!cfg) return
    const m = await myself()
    if (id === m.id) return sync.leave()
    const k = await box()
    const s2 = b64u(rand(32))
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`${RELAY}/m/${k.id}`, { headers: auth(k.token), cache: 'no-store' })
      if (!res.ok) throw new Error(`Relay said ${res.status}`)
      const v = Number((res.headers.get('ETag') || '0').replace(/\D/g, ''))
      const got = await unseal(k.key, k.id, new Uint8Array(await res.arrayBuffer()))
      const devs: Record<string, Dev> = got.devices || {}
      const to: Record<string, string> = {}
      for (const [did, d] of Object.entries(devs)) {
        if (did === id || did === m.id) continue
        to[did] = b64u(await seal(await between(d.pub, 'timi move v1'), 'move' + did, { s: s2 }, 256))
      }
      const put = await fetch(`${RELAY}/m/${k.id}`, {
        method: 'PUT',
        headers: { ...auth(k.token), 'If-Match': `"${v}"`, 'Content-Type': 'application/octet-stream' },
        body: (await seal(k.key, k.id, { t: 'timi', v: 2, moved: { by: m.pub, to } })) as BodyInit,
      })
      if (put.status === 412) continue
      if (!put.ok) throw new Error(`Relay said ${put.status}`)
      delete devs[id]
      devices = devs
      cfg = { s: s2 }
      keys = null
      saveCfg()
      // The new box starts from what this device has; BASE stays, so nothing deleted comes back.
      tell('syncing')
      return sync.now()
    }
    throw new Error('busy')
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

// ——— recovery key ———

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function toKey(b: Uint8Array) {
  let bits = 0
  let v = 0
  let out = ''
  for (const x of b) {
    v = (v << 8) | x
    bits += 8
    while (bits >= 5) out += B32[(v >>> (bits -= 5)) & 31]
  }
  if (bits) out += B32[(v << (5 - bits)) & 31]
  return out.replace(/(.{4})(?=.)/g, '$1-')
}
function fromKey(text: string) {
  const c = text.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (c.length !== 52 || ![...c].every((x) => B32.includes(x))) return null
  const out = new Uint8Array(32)
  let bits = 0
  let v = 0
  let i = 0
  for (const ch of c) {
    v = ((v << 5) | B32.indexOf(ch)) & 0xffff
    bits += 5
    if (bits >= 8 && i < 32) out[i++] = (v >>> (bits -= 8)) & 255
  }
  return out
}

// ——— pairing ———

const pairKeys = (p: Uint8Array) => derive(p, 'timi pair v2')
const pairLink = (p: Uint8Array) => `${location.origin}${location.pathname}#pair=${b64u(p)}`
const CODE_LIFE = 2 * 60e3
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
type PK = Awaited<ReturnType<typeof pairKeys>>
const put = async (k: PK, slot: string, value: unknown) => {
  const res = await fetch(`${RELAY}/h/${k.id}/${slot}`, { method: 'PUT', body: (await seal(k.key, k.id + slot, value, 256)) as BodyInit })
  if (!res.ok) throw new Error(res.status === 409 ? 'used' : `Relay said ${res.status}`)
}
/** Waits for a slot; reading it empties it. */
async function take(k: PK, slot: string, until: number, stopped: () => boolean) {
  while (!stopped() && Date.now() < until) {
    const res = await fetch(`${RELAY}/h/${k.id}/${slot}`, { cache: 'no-store' }).catch(() => null)
    if (res?.ok) {
      const raw = new Uint8Array(await res.arrayBuffer())
      return { raw, value: await unseal(k.key, k.id + slot, raw) }
    }
    if (res && res.status !== 404) throw new Error(res.status === 410 ? 'used' : `Relay said ${res.status}`)
    await sleep(1200)
  }
  throw new Error(stopped() ? 'cancelled' : 'expired')
}
/** Four digits both devices show, from the answer only they and the relay have seen sealed. */
const check = async (raw: Uint8Array) => {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', raw as BufferSource))
  return String(new DataView(d.buffer).getUint32(0) % 10000).padStart(4, '0')
}

// A code to type, for a device without a camera: 12 characters, 60 bits. It opens nothing but a
// handoff that's read once and gone in 2 minutes; the stretch makes guessing it offline slow too.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const newShort = () => Array.from(rand(12), (b) => ABC[b & 31]).join('')
export const prettyShort = (c: string) => c.replace(/(.{4})(?=.)/g, '$1-')
/** A typed code, forgiving about case, dashes, spaces and O/0, I/L/1; null when it isn't one. */
export function parseShort(text: string) {
  const c = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return c.length === 12 && [...c].every((x) => ABC.includes(x)) ? c : null
}
async function stretch(code: string) {
  const base = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('timi pair code v1'), iterations: 300_000 }, base, 256))
}

export type Asking = { name: string; check: string; yes: () => void; no: () => void }
export type Pairing = { link: string; code?: string; until: number; done: Promise<void>; cancel: () => void }

/** Shows a code, then asks `confirm` about the device that answers it. */
export function showCode(typed: boolean, confirm: (a: Asking) => void): Pairing {
  const p = rand(32)
  const code = typed ? newShort() : undefined
  const until = Date.now() + CODE_LIFE
  let stopped = false
  const done = (async () => {
    const k = await pairKeys(code ? await stretch(code) : p)
    const stop = () => stopped
    const b = await take(k, 'b', until, stop)
    const digits = await check(b.raw)
    const ok = await new Promise<boolean>((yes) => confirm({ name: String(b.value.name || '').slice(0, 40), check: digits, yes: () => yes(true), no: () => yes(false) }))
    if (!ok) {
      await put(k, 'a', { no: 1 }).catch(() => {})
      throw new Error('cancelled')
    }
    const key = await between(b.value.pub, 'timi pair v2' + k.id)
    const m = await myself()
    if (cfg) {
      await put(k, 'a', { pub: m.pub, box: b64u(await seal(key, 'a', { s: cfg.s }, 256)) })
      return void sync.now()
    }
    await put(k, 'a', { pub: m.pub, box: b64u(await seal(key, 'a', { want: 1 }, 256)) })
    const c = await take(k, 'c', Date.now() + 30e3, stop)
    sync.join((await unseal(key, 'c', unb64u(c.value.box))).s)
  })()
  return { link: pairLink(p), code, until, done, cancel: () => (stopped = true) }
}

/** The pairing key in a scanned code or link, or null when it is not a Timi code. */
export function parsePair(text: string) {
  const m = text.match(/#pair=([A-Za-z0-9_-]{43})/)
  return m ? { p: unb64u(m[1]) } : null
}

/** This device scanned a code or had one typed in. `shown` gets the check to show while the other device asks. */
export async function answer(code: { p: Uint8Array } | { typed: string }, shown: (check: string) => void) {
  const k = await pairKeys('typed' in code ? await stretch(code.typed) : code.p)
  const m = await myself()
  const sealed = await seal(k.key, k.id + 'b', { name: m.name, pub: m.pub }, 256)
  const res = await fetch(`${RELAY}/h/${k.id}/b`, { method: 'PUT', body: sealed as BodyInit })
  if (!res.ok) throw new Error(res.status === 409 ? 'used' : `Relay said ${res.status}`)
  shown(await check(sealed))
  const a = (await take(k, 'a', Date.now() + CODE_LIFE, () => false)).value
  if (a.no || !a.pub) throw new Error('declined')
  const key = await between(a.pub, 'timi pair v2' + k.id)
  const got = await unseal(key, 'a', unb64u(a.box))
  if (got.s) return sync.join(got.s)
  const s = cfg?.s || b64u(rand(32))
  await put(k, 'c', { box: b64u(await seal(key, 'c', { s }, 256)) })
  sync.join(s)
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
