// Formatting buttons: the same text edits for the message field and a fragment being edited.
// Both hand in the text and the selection, and get back the new text and selection.

export type Edit = { value: string; a: number; b: number }

/**
 * Puts open/close around the selection. With nothing selected it takes the word the caret is
 * in, or else leaves an empty pair with the caret inside. Already wrapped: unwraps it.
 */
export function wrap({ value, a, b }: Edit, open: string, close: string, word = true): Edit {
  if (a === b && word) {
    const l = value.slice(0, a).match(/[\p{L}\p{N}'’-]+$/u)?.[0].length ?? 0
    const r = value.slice(a).match(/^[\p{L}\p{N}'’-]+/u)?.[0].length ?? 0
    if (l + r) {
      a -= l
      b += r
    }
  }
  if (value.slice(a - open.length, a) === open && value.slice(b, b + close.length) === close)
    return { value: value.slice(0, a - open.length) + value.slice(a, b) + value.slice(b + close.length), a: a - open.length, b: b - open.length }
  const sel = value.slice(a, b)
  if (sel.startsWith(open) && sel.endsWith(close) && sel.length >= open.length + close.length)
    return { value: value.slice(0, a) + sel.slice(open.length, sel.length - close.length) + value.slice(b), a, b: b - open.length - close.length }
  const next = value.slice(0, a) + open + sel + close + value.slice(b)
  return sel ? { value: next, a: a + open.length, b: b + open.length } : { value: next, a: a + open.length, b: a + open.length }
}

/** A [direction]: brackets around the selection, or an empty pair, with a space before it. */
export function direction(e: Edit): Edit {
  const pad = e.a && !/\s/.test(e.value[e.a - 1]) ? ' ' : ''
  const sel = e.value.slice(e.a, e.b)
  const ins = `${pad}[${sel}]`
  const value = e.value.slice(0, e.a) + ins + e.value.slice(e.b)
  const at = sel ? e.a + ins.length : e.a + pad.length + 1
  return { value, a: at, b: at }
}

/** Makes the selected lines list items ("- "), or plain lines again if they all are. */
export function list({ value, a, b }: Edit): Edit {
  const start = value.lastIndexOf('\n', a - 1) + 1
  let end = value.indexOf('\n', b)
  if (end < 0) end = value.length
  const lines = value.slice(start, end).split('\n')
  const is = (l: string) => /^\s*[-*•]\s/.test(l)
  const all = lines.filter((l) => l.trim()).every(is) && lines.some((l) => l.trim())
  let da = 0
  const out = lines.map((l, i) => {
    if (all) {
      const m = l.match(/^\s*[-*•]\s+/)
      if (!m) return l
      if (i === 0) da = -Math.min(m[0].length, a - start)
      return l.slice(m[0].length)
    }
    if (!l.trim() && lines.length > 1) return l
    if (i === 0) da = 2
    return is(l) ? l : '- ' + l
  })
  const block = out.join('\n')
  const diff = block.length - (end - start)
  return { value: value.slice(0, start) + block + value.slice(end), a: a + da, b: b + diff }
}
