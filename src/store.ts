import { versions, type Version } from './versions'
import { de, t } from './i18n'
// Timi's data: every speech lives in this browser's localStorage and nowhere else.
// The format is the same as the first prototype's, so its backups restore here.

export type Block = { id: string; text: string; h?: boolean; c?: boolean; p?: boolean }
export type Doc = { id: string; title: string; updated: number; blocks: Block[]; sample?: boolean }
type State = { docs: Doc[]; cur: string }

const KEY = 'speechblocks.v1'
export const WPM = 130

export const uid = () => Math.random().toString(36).slice(2, 10)
/**
 * Pause marks, the way speakers mark a script: / a breath (½ s), // a pause (2 s), /// a long
 * one (3 s). Only a slash standing alone counts, so and/or, 24/7 and links stay text.
 */
const MARK = /(^|\s)(\/{1,3})(?=\s|$)/g
const MARK_S = [0, 0.5, 2, 3]
export const isMark = (w: string) => /^\/{1,3}$/.test(w)
export const marksOf = (text: string) => {
  let s = 0
  for (const m of text.matchAll(MARK)) s += MARK_S[m[2].length]
  return s
}
/** The text in runs: [text, 0] and [slashes, how many]. */
export function splitMarks(text: string): [string, number][] {
  const out: [string, number][] = []
  let last = 0
  for (const m of text.matchAll(MARK)) {
    const at = m.index! + m[1].length
    if (at > last) out.push([text.slice(last, at), 0])
    out.push([m[2], m[2].length])
    last = at + m[2].length
  }
  if (last < text.length) out.push([text.slice(last), 0])
  return out
}
export const markSecs = (n: number) => MARK_S[n]
/**
 * Directions, as scripts write them: [raise glass], [look at Anna]. They are for the speaker,
 * not the room, so they count neither as words nor as time.
 */
const DIR = /\[[^[\]\n]*\]/g
export const said = (text: string) => text.replace(DIR, ' ')
export const hasDir = (text: string) => /\[[^[\]\n]*\]/.test(text)
/** The text in runs: [text, 0], [slashes, how many] and [direction, -1]. */
export function splitRuns(text: string): [string, number][] {
  const out: [string, number][] = []
  let last = 0
  for (const m of text.matchAll(DIR)) {
    if (m.index! > last) out.push(...splitMarks(text.slice(last, m.index!)))
    out.push([m[0], -1])
    last = m.index! + m[0].length
  }
  if (last < text.length) out.push(...splitMarks(text.slice(last)))
  return out
}
/** A word has a letter or a digit: list dashes, dashes, marks and stars don't count. */
export const words = (s: string) => (said(s).match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

/**
 * Formatting, written the way chat apps do: **bold**, *italic* or _italic_, __underline__, and
 * "- " at the start of a line for a list item. It stays in the text as typed (so it is what you
 * see while editing, and what text exports keep); it is drawn when the fragment is shown.
 */
export type Seg = { t: string; k: number; b?: boolean; i?: boolean; u?: boolean }
type Fmt = { b?: boolean; i?: boolean; u?: boolean }
const EMPH = /\*\*(?=\S)([^\n]*?\S)\*\*(?!\*)|__(?=\S)([^\n]*?\S)__(?!_)|(?<![\p{L}\p{N}*\\])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])/u
const BULLET = /^(\s*)[-*•]\s+/
function inline(text: string, f: Fmt, out: Seg[]) {
  let rest = text
  while (rest) {
    const m = rest.match(EMPH)
    if (!m) break
    if (m.index) for (const [t, k] of splitRuns(rest.slice(0, m.index))) out.push({ t, k, ...f })
    const [inner, g] = m[1] != null ? [m[1], { b: true }] : m[2] != null ? [m[2], { u: true }] : [m[3] ?? m[4], { i: true }]
    inline(inner, { ...f, ...g }, out)
    rest = rest.slice(m.index! + m[0].length)
  }
  if (rest) for (const [t, k] of splitRuns(rest)) out.push({ t, k, ...f })
}
/** The text as drawn: runs of text (k 0), pause marks (1–3), directions (-1) and bullets (-2). */
export function rich(text: string): Seg[] {
  const out: Seg[] = []
  text.split('\n').forEach((line, n) => {
    if (n) out.push({ t: '\n', k: 0 })
    const m = line.match(BULLET)
    if (m) {
      if (m[1]) out.push({ t: m[1], k: 0 })
      out.push({ t: '•', k: -2 })
      line = line.slice(m[0].length)
    }
    inline(line, {}, out)
  })
  return out
}
export const isPlain = (segs: Seg[]) => segs.every((s) => !s.k && !s.b && !s.i && !s.u)
/** The text without its formatting signs and directions: for previews. */
export const flat = (text: string) =>
  rich(text)
    .filter((s) => s.k !== -1)
    .map((s) => (s.k === -2 ? '• ' : s.t))
    .join('')
    .replace(/[ \t]+/g, ' ')
    .trim()

/**
 * Markdown pasted or typed into the field: "# " lines become section headings, and blank lines
 * separate fragments. Plain text comes back as one fragment.
 */
export function fromMarkdown(text: string): { text: string; h?: boolean }[] {
  if (!/^#{1,6}\s+\S/m.test(text) && !/\n[ \t]*\n/.test(text)) return [{ text }]
  const out: { text: string; h?: boolean }[] = []
  let para: string[] = []
  const flush = () => {
    const t = para.join('\n').trim()
    if (t) out.push({ text: t })
    para = []
  }
  for (const line of text.split('\n')) {
    const h = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/)
    if (h) {
      flush()
      out.push({ text: h[1].replace(/\*\*|__/g, ''), h: true })
    } else if (!line.trim()) flush()
    else para.push(line)
  }
  flush()
  return out.length ? out : [{ text }]
}
export const spoken = (b: Block) => !b.h && !b.p
/** A fragment of nothing but line breaks is a pause: a second for each break. */
export const pauseOf = (text: string) => (!text.trim() && text.includes('\n') ? text.split('\n').length - 1 : 0)
export const pauseLabel = (n: number) => `${t('Pause', 'Pause')} · ${n} s`
/** Seconds of silence in a fragment: a pause fragment's, or its pause marks'. */
export const pauseSecs = (text: string) => pauseOf(text) + marksOf(said(text))
/** How long words (and pauses, in seconds) take to say. */
export const dur = (w: number, pause = 0) => {
  const s = Math.round((w / WPM) * 60 + pause)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`
}
export const splitSentences = (t: string) =>
  t
    .split(/\n+/)
    .flatMap((p) => p.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) || [p])
    .map((s) => s.trim())
    .filter(Boolean)

const SAMPLE = de
  ? {
      title: 'Hochzeitsrede',
      blocks: [
        { h: true, text: 'Anfang' },
        { text: 'Guten Abend zusammen. Für alle, die mich nicht kennen: Ich bin schuld, dass die beiden sich kennengelernt haben.' },
        { text: 'Geschichte: der Campingurlaub, als das Zelt eingestürzt ist und sie einfach gelacht und im Auto geschlafen hat.' },
        { h: true, text: 'Mitte' },
        { text: 'Was ich an den beiden am meisten bewundere: Sie machen sich gegenseitig mutiger.' },
        { text: 'Den Eltern fürs Ausrichten danken. Den Garten erwähnen. Kurz halten.' },
        { text: 'Vielleicht: der Karaoke-Abend?', p: true },
        { h: true, text: 'Schluss' },
        { text: 'Bitte hebt eure Gläser – auf ein Leben voller eingestürzter Zelte, über die man trotzdem lacht.' },
      ],
    }
  : {
      title: 'Wedding toast',
      blocks: [
        { h: true, text: 'Opening' },
        { text: 'Good evening everyone. For those who don’t know me, I’m the one who introduced these two.' },
        { text: 'Story: the camping trip where the tent collapsed and she just laughed and slept in the car.' },
        { h: true, text: 'Middle' },
        { text: 'What I admire most is how they make each other braver.' },
        { text: 'Thank the parents for hosting. Mention the garden. Keep it short.' },
        { text: 'Maybe: the karaoke night?', p: true },
        { h: true, text: 'Close' },
        { text: 'Please raise your glasses — to a lifetime of collapsed tents and laughing anyway.' },
      ],
    }

const sample = (): Doc => ({
  id: uid(),
  title: SAMPLE.title,
  updated: Date.now(),
  sample: true,
  blocks: SAMPLE.blocks.map((b) => ({ id: uid(), ...b })),
})

/** Nothing written on this device before: someone opening Timi for the first time. */
export const fresh = !localStorage.getItem(KEY)

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s && Array.isArray(s.docs) && s.docs.length) return s
  } catch {}
  const d = sample()
  return { docs: [d], cur: d.id }
}

let S: State = load()
// What every piece looked like when Timi opened: the first stop of its time machine.
versions.note(S.docs, true)
let undoStack: string[] = []
let version = 0
const listeners = new Set<() => void>()

let noteTimer = 0
const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S))
  } catch {}
  // A moment after the changes stop, note a version of each piece that changed.
  clearTimeout(noteTimer)
  noteTimer = window.setTimeout(() => versions.note(S.docs), 1500)
}

export const store = {
  get state() {
    return S
  },
  doc(): Doc {
    return S.docs.find((d) => d.id === S.cur) || S.docs[0]
  },
  idx(id: string) {
    return store.doc().blocks.findIndex((b) => b.id === id)
  },
  blk(id: string): Block | undefined {
    return store.doc().blocks[store.idx(id)]
  },
  /** Mark the current speech changed, write it, tell the UI. */
  save() {
    const d = store.doc()
    d.updated = Date.now()
    delete d.sample
    persist()
    store.emit()
  },
  persist() {
    persist()
    store.emit()
  },
  snap() {
    undoStack.push(JSON.stringify(S))
    if (undoStack.length > 120) undoStack.shift()
  },
  dropSnap() {
    undoStack.pop()
  },
  undo(): boolean {
    const p = undoStack.pop()
    if (!p) return false
    S = JSON.parse(p)
    persist()
    store.emit()
    return true
  },
  setCurrent(id: string) {
    const d = S.docs.find((x) => x.id === id)
    if (d) versions.note([d], true)
    S.cur = id
    persist()
    store.emit()
  },
  newDoc() {
    store.snap()
    const d: Doc = { id: uid(), title: '', blocks: [], updated: Date.now() }
    S.docs.push(d)
    S.cur = d.id
    persist()
    store.emit()
  },
  /** Put a piece back the way it was in a version. Undo brings back what was there. */
  restoreVersion(id: string, v: Version) {
    const d = S.docs.find((x) => x.id === id)
    if (!d) return
    store.snap()
    versions.note([d], true)
    d.title = v.title
    d.blocks = structuredClone(v.blocks)
    store.save()
  },
  /** The sample piece, back again: to try the gestures on. Opens it if it is still there. */
  addSample() {
    const had = S.docs.find((d) => d.sample)
    if (had) return had.id
    const d = sample()
    d.updated = Date.now()
    S.docs.push(d)
    persist()
    store.emit()
    return d.id
  },
  /** Drop pieces that never got a title or a fragment, the way an empty note disappears. */
  /** Drops empty pieces; with keepCur, not the open one (the side list switches without leaving it). */
  prune(keepCur = false) {
    const keep = S.docs.filter((d) => d.blocks.length || d.title.trim() || (keepCur && d.id === S.cur))
    if (keep.length === S.docs.length) return
    S.docs = keep.length ? keep : [{ id: uid(), title: '', blocks: [], updated: Date.now() }]
    if (!S.docs.some((d) => d.id === S.cur)) S.cur = S.docs[0].id
    persist()
    store.emit()
  },
  deleteDoc(id: string) {
    store.snap()
    S.docs = S.docs.filter((d) => d.id !== id)
    if (!S.docs.length) S.docs.push({ id: uid(), title: '', blocks: [], updated: Date.now() })
    if (!S.docs.some((d) => d.id === S.cur)) S.cur = S.docs[0].id
    persist()
    store.emit()
  },
  /** Takes over the pieces as joined with another device's. Undo goes back to before. */
  replaceDocs(docs: Doc[]) {
    store.snap()
    S.docs = docs.length ? docs : [{ id: uid(), title: '', blocks: [], updated: Date.now() }]
    persist()
    store.emit()
  },
  backup() {
    return JSON.stringify({ speechblocks: 1, docs: S.docs })
  },
  /** Adds the speeches of a backup; returns how many, or -1 when the text is not a backup. */
  restore(text: string): number {
    let data: any
    try {
      data = JSON.parse(text)
    } catch {
      return -1
    }
    if (!data || !Array.isArray(data.docs)) return -1
    store.snap()
    let n = 0
    for (const d of data.docs) {
      if (!d || !Array.isArray(d.blocks)) continue
      S.docs.push({
        id: uid(),
        title: String(d.title || t('Restored piece', 'Wiederhergestellter Text')),
        updated: Number(d.updated) || Date.now(),
        blocks: d.blocks.map((b: any) => ({ id: uid(), text: String(b?.text ?? ''), ...(b?.h ? { h: true } : {}), ...(b?.c ? { c: true } : {}), ...(b?.p ? { p: true } : {}) })),
      })
      n++
    }
    if (n) S.cur = S.docs[S.docs.length - 1].id
    persist()
    store.emit()
    return n
  },
  stats(d: Doc = store.doc()) {
    const sp = d.blocks.filter(spoken)
    const w = sp.reduce((a, b) => a + words(b.text), 0)
    const pause = sp.reduce((a, b) => a + pauseSecs(b.text), 0)
    return { blocks: sp.length, words: w, pause, parked: d.blocks.filter((b) => b.p).length, time: dur(w, pause) }
  },
  emit() {
    version++
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  version: () => version,
}

// Another tab of Timi changed the speeches: take them over.
addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return
  try {
    S = JSON.parse(e.newValue)
    store.emit()
  } catch {}
})
