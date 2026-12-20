// Search across every piece: titles, fragments (parked ones too) and fragments that only
// live on in an earlier version. Runs on the device, in memory.
//
// Forgiving on purpose: capitals and accents don't matter, every word you type has to appear
// (in any order), and the start of a word is enough ("raise gla" finds "Raise your glasses").

import { store, type Block, type Doc } from './store'
import { versions } from './versions'

export type Hit = {
  doc: Doc
  /** The fragment, or none when the title matched. */
  block?: Block
  /** Only in an earlier version of the piece, no longer in it. */
  earlier?: number
  score: number
}

/**
 * Lower case, no accents, and German spelled either way: "Café" is "cafe", "Grüße" is
 * "Gruesse" and "grusse". Umlauts and their ae / oe / ue spellings fold to the plain vowel,
 * ß to ss.
 */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1')

/**
 * The same folding, one character at a time, remembering where each folded character came
 * from, so a match in the folded text can be marked in the original.
 */
function foldMap(text: string): { f: string; at: number[] } {
  const ch: string[] = []
  const from: number[] = []
  let i = 0
  for (const c of text) {
    for (const x of fold1(c)) {
      ch.push(x)
      from.push(i)
    }
    i += c.length
  }
  let f = ''
  const at: number[] = []
  for (let k = 0; k < ch.length; k++) {
    f += ch[k]
    at.push(from[k])
    if ((ch[k] === 'a' || ch[k] === 'o' || ch[k] === 'u') && ch[k + 1] === 'e') k++
  }
  at.push(text.length)
  return { f, at }
}
const fold1 = (c: string) =>
  c
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')

export const terms = (q: string) => fold(q).split(/\s+/).filter(Boolean)

/** How well a text matches all the terms; 0 when one is missing. */
function score(text: string, ts: string[]) {
  const f = fold(text)
  let total = 0
  for (const t of ts) {
    const at = f.indexOf(t)
    if (at < 0) return 0
    const wordStart = at === 0 || /[^\p{L}\p{N}]/u.test(f[at - 1])
    const wholeWord = wordStart && !/[\p{L}\p{N}]/u.test(f[at + t.length] ?? ' ')
    total += 1 + (wordStart ? 2 : 0) + (wholeWord ? 1 : 0) + (at === 0 ? 1 : 0)
  }
  // A short fragment that matches is more to the point than a long one.
  return total + Math.max(0, 2 - f.length / 400)
}

export function search(q: string, limit = 60): Hit[] {
  const ts = terms(q)
  if (!ts.length) return []
  const hits: Hit[] = []
  for (const doc of store.state.docs) {
    if (!doc.blocks.length && !doc.title.trim()) continue
    const st = score(doc.title, ts)
    if (st) hits.push({ doc, score: st + 4 })
    const now = new Set(doc.blocks.map((b) => b.text))
    for (const block of doc.blocks) {
      const s = score(block.text, ts)
      if (s) hits.push({ doc, block, score: s + (block.h ? 1 : 0) - (block.p ? 0.5 : 0) })
    }
    // Fragments you removed or rewrote, as they were in the latest version that had them.
    const seen = new Set<string>()
    const vs = versions.of(doc.id)
    for (let i = vs.length - 1; i >= 0; i--) {
      for (const block of vs[i].blocks) {
        if (now.has(block.text) || seen.has(block.text)) continue
        seen.add(block.text)
        const s = score(block.text, ts)
        if (s) hits.push({ doc, block, earlier: vs[i].t, score: s - 2 })
      }
    }
  }
  // Best first; among equals, the most recently changed piece first.
  return hits.sort((a, b) => b.score - a.score || b.doc.updated - a.doc.updated).slice(0, limit)
}

/**
 * The parts of a text to show, with the matches marked: [text, isMatch][]. Long texts are
 * cut to a window around the first match.
 */
export function marks(text: string, ts: string[], window = 160): [string, boolean][] {
  const { f, at } = foldMap(text)
  const on = new Array<boolean>(text.length).fill(false)
  for (const t of ts) {
    if (!t) continue
    let k = f.indexOf(t)
    while (k >= 0) {
      // A match can end inside one letter that folded to two (ß → ss): mark the whole letter.
      const end = Math.max(at[k + t.length], at[k + t.length - 1] + 1)
      for (let x = at[k]; x < end; x++) on[x] = true
      k = f.indexOf(t, k + t.length)
    }
  }
  let from = 0
  let to = text.length
  if (text.length > window) {
    const first = on.indexOf(true)
    from = Math.max(0, first - 40)
    if (from > 0) from = text.lastIndexOf(' ', from) + 1
    to = Math.min(text.length, from + window)
  }
  const out: [string, boolean][] = []
  if (from > 0) out.push(['…', false])
  for (let k = from; k < to; ) {
    let e = k
    while (e < to && on[e] === on[k]) e++
    out.push([text.slice(k, e), on[k]])
    k = e
  }
  if (to < text.length) out.push(['…', false])
  return out
}

// Words too common to say what a text is about (English and German).
const STOP = new Set(
  // (folded like the words they are compared with)
  `the and for are but not you your with this that have from they will would there their what about which when make like just know into than then them these some could other more also only over very after most such here even well were been being does doing because through while where those your yours ours our who whom she her his him its it's i'm i've don't can't
der die das und ist nicht ein eine einen einem einer eines ich du er sie es wir ihr mit auf für von den dem des sich auch noch nur wie aber oder wenn dann als bei aus nach so zu im in am an um was wer wo hat haben sind war waren wird werden kann mehr sehr schon hier dort diese dieser dieses jetzt immer doch mal man mein meine dein deine uns euch ihm ihn ihnen dass weil über unter zum zur vom beim ins durch gegen ohne ganz alle alles viel viele gibt geht einfach eigentlich`
    .split(/\s+/)
    .map((w) => fold(w)),
)

/**
 * A word without its ending, so "Zelt", "Zelte" and "Zelten", or "tent" and "tents", count as
 * one word. Rough on purpose: it only has to group words, never to be shown.
 */
const ENDINGS = ['ungen', 'ung', 'heit', 'keit', 'ing', 'en', 'er', 'es', 'em', 'ed', 'e', 's', 'n']
export function stem(w: string) {
  for (const e of ENDINGS) if (w.length - e.length >= 4 && w.endsWith(e)) return w.slice(0, -e.length)
  return w
}

const wordsOf = (text: string) =>
  fold(text)
    .match(/[\p{L}\p{N}]{3,}/gu)
    ?.filter((w) => !STOP.has(w))
    .map(stem) ?? []

/**
 * Fragments from your other pieces that fit the piece you're writing: they share its rarer
 * words (a word found in few fragments counts for more). With nothing related, the most
 * recent fragments from your other pieces. Returns the hits and the shared words, to mark.
 */
export function related(docId: string, limit = 6): { hits: Hit[]; words: string[]; recent: boolean } {
  const docs = store.state.docs.filter((d) => d.blocks.length)
  const here = docs.find((d) => d.id === docId)
  const others = docs.filter((d) => d.id !== docId)
  const pool = others.flatMap((doc) => doc.blocks.filter((b) => !b.h).map((block) => ({ doc, block, words: new Set(wordsOf(block.text)) })))
  if (!pool.length) return { hits: [], words: [], recent: false }
  // How many fragments each word appears in, to weigh rare words up.
  const df = new Map<string, number>()
  for (const f of pool) for (const w of f.words) df.set(w, (df.get(w) ?? 0) + 1)
  // The piece's own words; the latest fragments count double: they are where you are.
  const mine = new Map<string, number>()
  here?.blocks.forEach((b, i, all) => {
    const weight = i >= all.length - 2 ? 2 : 1
    for (const w of wordsOf(b.text)) mine.set(w, Math.max(mine.get(w) ?? 0, weight))
  })
  const ownTexts = new Set(here?.blocks.map((b) => b.text))
  const scored = pool
    .filter((f) => !ownTexts.has(f.block.text))
    .map((f) => {
      let s = 0
      for (const w of f.words) {
        const m = mine.get(w)
        if (m) s += m * Math.log(1 + pool.length / (df.get(w) ?? 1))
      }
      return { ...f, score: s }
    })
  const hits = scored
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
  if (hits.length) {
    const shared = new Set<string>()
    for (const h of hits) for (const w of h.words) if (mine.has(w)) shared.add(w)
    return { hits: hits.map((h) => ({ doc: h.doc, block: h.block, score: h.score })), words: [...shared], recent: false }
  }
  const recent = scored.sort((a, b) => b.doc.updated - a.doc.updated).slice(0, limit)
  return { hits: recent.map((h) => ({ doc: h.doc, block: h.block, score: 0 })), words: [], recent: true }
}
