// Joining what two devices wrote. Pure: no storage, no network, so it can be tested alone.
//
// `base` is what both last agreed on (the last sync). Against it each side's changes are clear:
//   - a piece only one side changed takes that side's version,
//   - a piece both changed is merged fragment by fragment; a fragment both changed differently
//     keeps the version of the side that wrote last,
//   - a piece deleted on one side goes, unless the other side changed it meanwhile,
//   - with no base (the first sync of a device) everything of both is kept.
// Untouched sample pieces count once.

import type { Block, Doc } from './store'

const sameBlock = (a: Block, b: Block) => a.text === b.text && !a.h === !b.h && !a.c === !b.c && !a.p === !b.p
const sameDoc = (a: Doc, b: Doc) => a.title === b.title && a.blocks.length === b.blocks.length && a.blocks.every((x, i) => x.id === b.blocks[i].id && sameBlock(x, b.blocks[i]))
const byId = <T extends { id: string }>(list: T[] | null | undefined) => new Map((list || []).map((x) => [x.id, x]))

/** Picks one of two concurrent edits of a thing, given the common ancestor. */
function pick<T>(b: T | undefined, l: T, r: T, eq: (x: T, y: T) => boolean, localWins: boolean): T {
  if (eq(l, r)) return l
  if (b && eq(l, b)) return r
  if (b && eq(r, b)) return l
  return localWins ? l : r
}

/** The ids of `list` that are also in `base`, in order: did this side move things around? */
const reordered = (base: Doc, side: Doc) => {
  const inBase = new Set(base.blocks.map((x) => x.id))
  const inSide = new Set(side.blocks.map((x) => x.id))
  const a = base.blocks.map((x) => x.id).filter((id) => inSide.has(id))
  const b = side.blocks.map((x) => x.id).filter((id) => inBase.has(id))
  return a.some((id, i) => id !== b[i])
}

export function mergeDoc(b: Doc | undefined, l: Doc, r: Doc): Doc {
  if (sameDoc(l, r)) return l.updated >= r.updated ? l : { ...l, updated: r.updated }
  if (b && sameDoc(l, b)) return r
  if (b && sameDoc(r, b)) return l
  const localWins = l.updated >= r.updated
  const B = byId(b?.blocks), L = byId(l.blocks), R = byId(r.blocks)

  const keep = new Map<string, Block>()
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const bb = B.get(id), lb = L.get(id), rb = R.get(id)
    if (lb && rb) keep.set(id, pick(bb, lb, rb, sameBlock, localWins))
    else {
      const one = (lb || rb)!
      // Deleted on the other side: gone, unless this side changed it after.
      if (bb && sameBlock(one, bb)) continue
      keep.set(id, one)
    }
  }

  // Order: of the side that moved things (or wrote last), with the other side's new fragments
  // slotted in right after the fragment they followed there.
  const lMoved = b ? reordered(b, l) : false, rMoved = b ? reordered(b, r) : false
  const lead = lMoved !== rMoved ? (lMoved ? l : r) : localWins ? l : r
  const other = lead === l ? r : l
  const order = lead.blocks.map((x) => x.id).filter((id) => keep.has(id))
  const placed = new Set(order)
  let after: string | null = null
  for (const x of other.blocks) {
    if (!keep.has(x.id)) continue
    if (!placed.has(x.id)) {
      order.splice(after === null ? 0 : order.indexOf(after) + 1, 0, x.id)
      placed.add(x.id)
    }
    after = x.id
  }

  return {
    id: l.id,
    title: pick(b?.title, l.title, r.title, (x, y) => x === y, localWins),
    updated: Math.max(l.updated, r.updated),
    blocks: order.map((id) => keep.get(id)!),
  }
}

export function merge(base: Doc[] | null, local: Doc[], remote: Doc[]): Doc[] {
  const B = byId(base), L = byId(local), R = byId(remote)
  const out: Doc[] = []
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const b = B.get(id), l = L.get(id), r = R.get(id)
    if (l && r) out.push(mergeDoc(b, l, r))
    else {
      const one = (l || r)!
      if (b && sameDoc(one, b)) continue // the other side deleted it and this side left it alone
      out.push(one)
    }
  }
  // Every device starts with the sample piece; untouched, it counts once.
  const samples = out.filter((d) => d.sample)
  const keepSample = samples.find((d) => L.has(d.id)) || samples[0]
  return out.filter((d) => !d.sample || d === keepSample)
}

export const sameDocs = (a: Doc[], b: Doc[]) => a.length === b.length && a.every((d, i) => d.id === b[i].id && sameDoc(d, b[i]) && !d.sample === !b[i].sample)
