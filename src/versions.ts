// Versions: a time machine for each piece. Kept on this device only, next to the pieces.
//
// After every change the piece's state is noted (a moment after typing stops). Close together,
// a newer note replaces the last one, so a burst of edits becomes one version. Older versions
// thin out: every one from the last hour, one per 10 minutes for a day, one per hour for a
// week, one per day after that, up to 200 per piece.

import type { Block, Doc } from './store'

/** `k`: a baseline (noted on opening), never replaced by a later note. */
export type Version = { t: number; title: string; blocks: Block[]; k?: 1 }

const KEY = 'timi.versions'
const BURST = 2 * 60e3
const MAX = 200

type All = Record<string, Version[]>

let all: All = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as All
  } catch {
    return {}
  }
})()

const sig = (v: { title: string; blocks: Block[] }) => JSON.stringify([v.title, v.blocks.map((b) => [b.text, b.h ? 1 : 0, b.p ? 1 : 0])])

function thin(list: Version[], now: number) {
  const seen = new Set<string>()
  const keep: Version[] = []
  // Newest first, so the latest version in each bucket survives.
  for (const v of [...list].reverse()) {
    const age = now - v.t
    const size = age < 3600e3 ? 0 : age < 864e5 ? 600e3 : age < 7 * 864e5 ? 3600e3 : 864e5
    const bucket = size ? `${size}:${Math.floor(v.t / size)}` : `t:${v.t}`
    if (seen.has(bucket)) continue
    seen.add(bucket)
    keep.push(v)
  }
  return keep.reverse().slice(-MAX)
}

function write() {
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all))
      return
    } catch {
      // Storage full: give up the oldest version of the piece with the most, and try again.
      const longest = Object.values(all).sort((a, b) => b.length - a.length)[0]
      if (!longest || longest.length < 2) return
      longest.shift()
    }
  }
}

export const versions = {
  /**
   * Note the state of these pieces, if it changed. A `baseline` (on start, on opening a piece)
   * is kept as it is; a note during an editing burst replaces the burst's previous note.
   */
  note(docs: Doc[], baseline = false) {
    const now = Date.now()
    let changed = false
    for (const d of docs) {
      if (!d.blocks.length && !d.title.trim()) continue
      const list = (all[d.id] ??= [])
      const last = list[list.length - 1]
      const v: Version = { t: now, title: d.title, blocks: structuredClone(d.blocks), ...(baseline ? { k: 1 as const } : {}) }
      if (last && sig(last) === sig(v)) continue
      if (last && !last.k && !baseline && now - last.t < BURST) list[list.length - 1] = v
      else list.push(v)
      all[d.id] = thin(list, now)
      changed = true
    }
    if (changed) write()
  },
  of(id: string): Version[] {
    return all[id] ?? []
  },
  /** Forget the versions of pieces that no longer exist. */
  forgetExcept(ids: string[]) {
    const keep = new Set(ids)
    let changed = false
    for (const id of Object.keys(all))
      if (!keep.has(id)) {
        delete all[id]
        changed = true
      }
    if (changed) write()
  },
  reload() {
    try {
      all = JSON.parse(localStorage.getItem(KEY) || '{}') as All
    } catch {}
  },
}
