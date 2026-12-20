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

/** Lower case, no accents: "Café" and "cafe" are the same word. */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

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
  const f = fold(text)
  // Folding can change lengths (rarely); fall back to no marks then.
  if (f.length !== text.length) return [[text.length > window ? text.slice(0, window) + '…' : text, false]]
  const on = new Array<boolean>(text.length).fill(false)
  for (const t of ts) {
    let at = f.indexOf(t)
    while (at >= 0) {
      for (let k = at; k < at + t.length; k++) on[k] = true
      at = f.indexOf(t, at + t.length)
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
