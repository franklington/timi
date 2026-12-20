// The bubble list: rendering, editing in place and every gesture (tap, hold, drag, drop to join,
// swipe, shake). Plain DOM on purpose: it runs at 60 fps under a finger and React would only get in
// the way. The glass around it (action bar, menus, toasts) is React, told through `ui`.

import type { Edit as TextEdit } from './format'
import { store, uid, words, dur, splitSentences, pauseOf, pauseLabel, pauseSecs, rich, isPlain, markSecs, type Block } from './store'
import { guessLang, t as say } from './i18n'
import { GATHER, gatherPage } from '@/components/liquid-glass/glass-gather'

/** Timings in ms and distances in px, tuned to feel like iOS. */
/** When a parked bubble changes its look: as the page, leant in towards it, is let go and the ripple starts out from it. */
const PARK_AT = GATHER.in

export const T = { pressIn: 90, lift: 380, tapSlop: 10, dragSlop: 7, mouseSlop: 4, mergeDwell: 420, mergeJitter: 16, swipe: 78, drop: 440, join: 260 }

export type EditorUI = {
  /** A bubble was held (or right-clicked): show the action bar for it. */
  hold: (id: string, el: HTMLElement) => void
  /** The bubble that was held is let go of, or something else started. */
  release: () => void
  toast: (message: string, undoable?: boolean) => void
  /** Asks before a fragment (or a heading, or a folded section) is deleted. */
  confirmDelete: (id: string) => Promise<boolean>
  /** Swiped to the right: rewrite the fragment in the message field. */
  compose: (id: string) => void
  /** Height of whatever covers the bottom of the list (the composer, the keyboard). */
  bottomInset: () => number
}

const buzz = (n: number | number[]) => {
  try {
    navigator.vibrate?.(n)
  } catch {}
}
const coarse = matchMedia('(pointer:coarse)').matches
const PO = (() => {
  const d = document.createElement('div')
  d.contentEditable = 'plaintext-only'
  return d.contentEditable === 'plaintext-only'
})()

const ICON = {
  del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4h6v3"/>',
  park: '<path d="M7 20V4h6.5a4.5 4.5 0 0 1 0 9H7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
}
const ic = (k: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`

type Unit = { id: string; ids: string[] }
type Edit = { id: string; el: HTMLElement; orig: string; keep?: boolean }
type Gesture = {
  li: HTMLElement
  id: string
  type: string
  x: number
  y: number
  cy: number
  mode: 'press' | 'swipe' | 'lift'
  pt?: number
  lt?: number
  dir?: 'l' | 'r'
  drag?: boolean
  items: HTMLElement[]
  rects: DOMRect[]
  d: number
  t: number
  s0: number
  off: number
  H: number
  dy: number
  vy: number
  rot: number
  last: number
  merge: number | null
  mc: number | null
  mAt: number
  mt?: number
  raf?: number
  canMerge: boolean
  /** Shaking while dragging: last x, its direction, where it last turned, and when it turned. */
  sx?: number
  sd?: number
  sa?: number
  turns?: number[]
  shx?: number
}

export class Editor {
  list: HTMLUListElement
  scroller: HTMLElement
  ui: EditorUI
  E: Edit | null = null
  P: Gesture | null = null
  held: string | null = null
  noClick = 0
  fresh: string | null = null
  joined: string | null = null
  /** The fragment being rewritten in the message field, marked in the list. */
  composing: string | null = null
  quiet = false
  private off: (() => void)[] = []

  constructor(list: HTMLUListElement, scroller: HTMLElement, ui: EditorUI) {
    this.list = list
    this.scroller = scroller
    this.ui = ui
    this.bind()
    this.off.push(
      store.subscribe(() => {
        if (this.quiet || this.P) return
        if (this.E) this.endEdit()
        this.render()
      }),
    )
    this.render()
  }

  destroy() {
    this.off.forEach((f) => f())
  }

  /* ---------- helpers ---------- */
  private save() {
    this.quiet = true
    store.save()
    this.quiet = false
  }
  private units(): Unit[] {
    const out: Unit[] = []
    let cur: Unit | null = null
    for (const b of store.doc().blocks) {
      if (b.h) {
        const u = { id: b.id, ids: [b.id] }
        out.push(u)
        cur = b.c ? u : null
      } else if (cur) cur.ids.push(b.id)
      else out.push({ id: b.id, ids: [b.id] })
    }
    return out
  }
  liOf(id: string) {
    return this.list.querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`)
  }
  private lis() {
    return [...this.list.querySelectorAll<HTMLElement>(':scope>li[data-id]')]
  }

  /* ---------- render ---------- */
  render() {
    const d = store.doc()
    const bl = d.blocks
    this.list.textContent = ''
    if (!bl.length) {
      const e = document.createElement('li')
      e.className = 'empty'
      e.innerHTML = say('<b>Talk to yourself</b><span>Send each thought as its own fragment. Then shape the piece by moving, joining and splitting them.</span>', '<b>Sprich mit dir selbst</b><span>Schick jeden Gedanken als eigenes Fragment. Dann formst du den Text, indem du sie verschiebst, verbindest und teilst.</span>')
      this.list.append(e)
    } else if (d.sample) {
      const h = document.createElement('li')
      h.className = 'hint'
      h.textContent = say('A sample piece to play with. Tap a fragment to edit it, hold one to move it, pause it over another to join them.', 'Ein Beispieltext zum Ausprobieren. Tippe auf ein Fragment, um es zu bearbeiten, halte es, um es zu verschieben, und lass es über einem anderen ruhen, um beide zu verbinden.')
      this.list.append(h)
    }
    for (const u of this.units()) {
      const b = store.blk(u.id)!
      const li = document.createElement('li')
      li.dataset.id = u.id
      const bb = document.createElement('div')
      bb.className = 'b'
      bb.tabIndex = 0
      const tx = document.createElement('span')
      tx.className = 'txt'
      if (b.h) tx.textContent = b.text
      else showMarks(tx, b.text)
      const lg = guessLang(b.text)
      if (lg) tx.lang = lg
      if (b.h) {
        li.classList.add('h')
        if (b.c) li.classList.add('c')
        const c = document.createElement('button')
        c.className = 'chev'
        c.type = 'button'
        c.innerHTML = ic('chev')
        c.setAttribute('aria-label', b.c ? say('Unfold section', 'Abschnitt aufklappen') : say('Fold section', 'Abschnitt einklappen'))
        c.setAttribute('aria-expanded', String(!b.c))
        bb.append(c, tx, document.createElement('small'))
      } else {
        bb.append(tx)
        if (b.p) li.classList.add('p')
        const n = pauseOf(b.text)
        if (n) {
          li.classList.add('pause')
          bb.dataset.pause = pauseLabel(n)
        }
        li.insertAdjacentHTML('beforeend', `<span class="sw l">${ic('park')}</span><span class="sw r">${ic('edit')}</span>`)
      }
      if (this.fresh && u.ids.includes(this.fresh)) li.classList.add('new')
      if (u.id === this.joined) li.classList.add('joined')
      if (u.id === this.held) li.classList.add('held')
      if (u.id === this.composing) li.classList.add('composing')
      li.prepend(bb)
      this.list.append(li)
    }
    this.fresh = this.joined = null
    this.meta()
  }

  /** Light refresh: heading times and bubble grouping, no rebuild. */
  meta() {
    const bl = store.doc().blocks
    const lis = this.lis()
    lis.forEach((li, i) => {
      const b = store.blk(li.dataset.id!)
      if (!b) return
      if (b.h) {
        let n = 0
        let w = 0
        let pause = 0
        for (let j = store.idx(b.id) + 1; j < bl.length && !bl[j].h; j++)
          if (!bl[j].p) {
            n++
            w += words(bl[j].text)
            pause += pauseSecs(bl[j].text)
          }
        li.querySelector('small')!.textContent = n ? dur(w, pause) : say('empty', 'leer')
        return
      }
      const solo = (x?: HTMLElement) => !x || x.classList.contains('h') || x.classList.contains('p') !== li.classList.contains('p')
      li.classList.toggle('gs', solo(lis[i - 1]))
      li.classList.toggle('ge', solo(lis[i + 1]))
    })
  }

  /** A block was added from the composer: show it arriving. */
  added(id: string, below: boolean) {
    this.fresh = id
    this.render()
    const li = this.liOf(id)
    if (below && li) li.scrollIntoView({ block: 'center', behavior: 'smooth' })
    else requestAnimationFrame(() => this.scroller.scrollTo({ top: this.scroller.scrollHeight, behavior: 'smooth' }))
    buzz(6)
  }

  /* ---------- editing in place ---------- */
  private caretOff(el: HTMLElement) {
    const s = getSelection()!
    if (!s.rangeCount || (!el.contains(s.anchorNode) && s.anchorNode !== el)) return plain(el).length
    const r = s.getRangeAt(0)
    const pre = document.createRange()
    pre.selectNodeContents(el)
    pre.setEnd(r.startContainer, r.startOffset)
    return plain(pre.cloneContents()).length
  }
  private setCaret(el: HTMLElement, off: number) {
    const r = document.createRange()
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let n: Text | null
    let left = off
    let placed = false
    while ((n = w.nextNode() as Text | null)) {
      if (left <= n.length) {
        r.setStart(n, left)
        placed = true
        break
      }
      left -= n.length
    }
    if (!placed) {
      r.selectNodeContents(el)
      r.collapse(false)
    }
    r.collapse(true)
    const s = getSelection()!
    s.removeAllRanges()
    s.addRange(r)
  }
  private caretAtPoint(x: number, y: number): Range | null {
    const d = document as any
    if (d.caretRangeFromPoint) return d.caretRangeFromPoint(x, y)
    if (d.caretPositionFromPoint) {
      const p = d.caretPositionFromPoint(x, y)
      if (p) {
        const r = document.createRange()
        r.setStart(p.offsetNode, p.offset)
        return r
      }
    }
    return null
  }
  beginEdit(id: string, at: 'start' | 'end' | 'point' | number, x = 0, y = 0) {
    if (this.E && this.E.id === id) return
    if (this.E) this.endEdit()
    this.release()
    const li = this.liOf(id)
    if (!li) return
    const el = li.querySelector<HTMLElement>('.txt')!
    store.snap()
    // Plain text while it is written: the marks are drawn again when it is done.
    if (el.children.length) el.textContent = store.blk(id)!.text
    this.E = { id, el, orig: store.blk(id)!.text }
    li.classList.add('editing')
    el.contentEditable = PO ? 'plaintext-only' : 'true'
    el.spellcheck = true
    el.focus({ preventScroll: true })
    if (at === 'point') {
      const r = this.caretAtPoint(x, y)
      if (r && el.contains(r.startContainer)) {
        const s = getSelection()!
        s.removeAllRanges()
        r.collapse(true)
        s.addRange(r)
      } else this.setCaret(el, 1e9)
    } else this.setCaret(el, at === 'start' ? 0 : typeof at === 'number' ? at : 1e9)
    setTimeout(() => this.reveal(li), coarse ? 320 : 0)
  }
  private reveal(li: HTMLElement) {
    const r = li.getBoundingClientRect()
    // bottomInset counts from the layout's bottom and includes the keyboard, so measure from
    // there: the visual viewport already leaves the keyboard out, and would count it twice.
    const bottom = innerHeight - this.ui.bottomInset() - 24
    const top = 90
    if (r.bottom > bottom) this.scroller.scrollBy({ top: r.bottom - bottom, behavior: 'smooth' })
    else if (r.top < top) this.scroller.scrollBy({ top: r.top - top, behavior: 'smooth' })
  }
  /**
   * A formatting button for the fragment being edited: it gets the text and selection, and
   * returns them changed. One undo step. Returns false when no fragment is being edited.
   */
  format(f: (e: TextEdit) => TextEdit) {
    if (!this.E) return false
    const el = this.E.el
    const s = getSelection()!
    const inside = s.rangeCount && (el.contains(s.anchorNode) || s.anchorNode === el)
    if (!inside) this.setCaret(el, plain(el).length)
    const value = plain(el)
    const r = getSelection()!.getRangeAt(0)
    const a = this.caretOff(el)
    const b = a + plain(r.cloneContents()).length
    const next = f({ value, a, b })
    const all = document.createRange()
    all.selectNodeContents(el)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(all)
    document.execCommand('insertText', false, next.value)
    if (el.textContent !== next.value) el.textContent = next.value
    this.select(el, next.a, next.b)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }
  private select(el: HTMLElement, a: number, b: number) {
    this.setCaret(el, b)
    const end = getSelection()!.getRangeAt(0)
    this.setCaret(el, a)
    const r = getSelection()!.getRangeAt(0)
    r.setEnd(end.startContainer, end.startOffset)
  }
  endEdit() {
    if (!this.E) return
    const { id, el, orig } = this.E
    this.E = null
    const b = store.blk(id)
    const li = el.closest('li')
    el.contentEditable = 'false'
    li?.classList.remove('editing')
    if (!b) return
    // Nothing but line breaks: a pause, kept as one break per second.
    const n = b.h ? 0 : pauseOf(plain(el))
    const t = n ? '\n'.repeat(n) : plain(el).trim()
    this.markPause(el, n)
    if (!t) {
      store.doc().blocks.splice(store.idx(id), 1)
      this.save()
      li?.remove()
      this.meta()
      return
    }
    b.text = t
    if (b.h) {
      if (el.textContent !== t) el.textContent = t
    } else showMarks(el, t)
    const lg = guessLang(t)
    if (lg) el.lang = lg
    else el.removeAttribute('lang')
    if (t === orig) store.dropSnap()
    else this.save()
    this.meta()
  }
  /** Shows a fragment as a pause of `n` seconds, or as text when `n` is 0. */
  private markPause(el: HTMLElement, n: number) {
    const li = el.closest('li')
    const bb = el.closest<HTMLElement>('.b')
    if (!li || !bb) return
    li.classList.toggle('pause', n > 0)
    if (n) bb.dataset.pause = pauseLabel(n)
    else delete bb.dataset.pause
  }
  /** Rebuild the list in the middle of an edit (a split, a join) without the blur ending it. */
  private relayout(fn: () => void) {
    if (this.E) this.E.keep = true
    fn()
    this.E = null
    this.render()
  }
  private onKeydown = (e: KeyboardEvent) => {
    const E = this.E
    const target = e.target as HTMLElement
    if (E && target === E.el) {
      const el = E.el
      const id = E.id
      const bl = store.doc().blocks
      const i = store.idx(id)
      const b = bl[i]
      const txt = plain(el)
      let off = this.caretOff(el)
      const sel = !getSelection()!.isCollapsed
      if (e.key === 'Enter' && e.shiftKey && !b.h) {
        e.preventDefault()
        document.execCommand('insertText', false, '\n')
        return
      }
      if (e.key === 'Enter' && !e.isComposing) {
        if (b.h) {
          // A heading: Return finishes.
          e.preventDefault()
          el.blur()
          return
        }
        if (!txt.trim()) {
          // An empty fragment: every Return is a second of pause.
          e.preventDefault()
          document.execCommand('insertText', false, '\n')
          this.markPause(el, pauseOf(plain(el)))
          buzz(4)
          return
        }
        if (txt[off - 1] !== '\n' || sel) {
          // One Return is a new line inside the fragment, as in any text.
          if (!PO) {
            e.preventDefault()
            document.execCommand('insertText', false, '\n')
          }
          return
        }
        // Return on an empty line (twice in a row) splits the fragment there.
        e.preventDefault()
        off -= 1
        const before = txt.slice(0, off).trimEnd()
        const after = txt.slice(off).trimStart()
        const nb: Block = { id: uid(), text: after }
        if (b.p) nb.p = true
        this.relayout(() => {
          b.text = before || txt
          if (!before && after) {
            b.text = after
            nb.text = ''
          }
          if (b.h && b.c) b.c = false
          bl.splice(i + 1, 0, nb)
          this.save()
        })
        if (!before && after) this.beginEdit(id, 'start')
        else this.beginEdit(nb.id, 'start')
        buzz(5)
        return
      }
      if (e.key === 'Backspace' && off === 0 && !sel && i > 0 && !(txt && !txt.trim())) {
        // Backspace at the very start joins the bubble to the one above.
        const prev = bl[i - 1]
        if (prev.h && txt) return
        e.preventDefault()
        const at = prev.text.length + (prev.text && txt && !prev.h ? 1 : 0)
        this.relayout(() => {
          if (!prev.h && txt) prev.text = prev.text + (prev.text ? ' ' : '') + txt
          bl.splice(i, 1)
          if (prev.c) prev.c = false
          this.save()
        })
        this.beginEdit(prev.id, prev.h ? 'end' : at)
        buzz(5)
        return
      }
      if (e.key === 'Delete' && off === txt.length && !sel && bl[i + 1] && !bl[i + 1].h && !b.h) {
        e.preventDefault()
        const n = bl[i + 1]
        this.relayout(() => {
          b.text = txt + (txt ? ' ' : '') + n.text
          bl.splice(i + 1, 1)
          this.save()
        })
        this.beginEdit(id, off)
        return
      }
      const vis = this.lis().map((l) => l.dataset.id!)
      const vi = vis.indexOf(id)
      if (e.key === 'ArrowUp' && off === 0 && vi > 0) {
        e.preventDefault()
        this.beginEdit(vis[vi - 1], 'end')
        return
      }
      if (e.key === 'ArrowDown' && off === txt.length && vi < vis.length - 1) {
        e.preventDefault()
        this.beginEdit(vis[vi + 1], 'start')
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        const li = el.closest('li')!
        el.blur()
        li.querySelector<HTMLElement>('.b')!.focus()
      }
      return
    }
    const li = target.closest<HTMLElement>('li[data-id]')
    if (!li || !target.classList.contains('b')) return
    const id = li.dataset.id!
    if (e.key === 'Enter') {
      e.preventDefault()
      this.beginEdit(id, 'end')
    }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault()
      this.hold(id)
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      this.moveUnit(id, e.key === 'ArrowUp' ? -1 : 1)
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      void this.askDelete(id)
    }
  }

  /* ---------- actions ---------- */
  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      this.ui.toast(say('Copied', 'Kopiert'))
    } catch {
      this.ui.toast(say('Copy was blocked. Select the text and copy it by hand.', 'Kopieren wurde blockiert. Markiere den Text und kopiere ihn von Hand.'))
    }
  }
  /** Scroll to a fragment and let it glow, unfolding its section if it is folded away. */
  show(id: string) {
    const bl = store.doc().blocks
    const i = store.idx(id)
    if (i < 0) return
    for (let k = i - 1; k >= 0; k--)
      if (bl[k].h) {
        if (bl[k].c) {
          bl[k].c = false
          this.save()
          this.render()
        }
        break
      }
    const li = this.liOf(id)
    if (!li) return
    li.scrollIntoView({ block: 'center', behavior: 'smooth' })
    li.classList.remove('found')
    void li.offsetWidth
    li.classList.add('found')
    setTimeout(() => li.classList.remove('found'), 1800)
  }
  act(a: string, id: string, settled = false) {
    if (this.E) this.endEdit()
    this.release()
    const bl = store.doc().blocks
    const i = store.idx(id)
    if (i < 0) return
    const b = bl[i]
    if (a === 'park' && !settled) {
      // Parking is told at once: the change is saved and the toast comes, and the page leans
      // in towards it. The bubble changes its look (blue to parked, or back) as the page is let
      // go and the ripple runs out over it, and is never redrawn, so nothing blinks after.
      const li = this.liOf(id)
      if (li && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        store.snap()
        b.p = !b.p
        this.save()
        // The page leans in towards the bubble itself and ripples out from it.
        const r = li.querySelector('.b')!.getBoundingClientRect()
        const rippled = gatherPage({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
        buzz(6)
        const parked = b.p
        setTimeout(() => {
          // An undo in the meantime has already redrawn the list.
          if (!li.isConnected || store.blk(id)?.p !== parked) return
          const bb = li.querySelector<HTMLElement>('.b')!
          bb.classList.add('restyling')
          li.classList.toggle('p', parked)
          this.meta()
          setTimeout(() => bb.classList.remove('restyling'), 520)
        }, rippled ? PARK_AT : 0)
        return
      }
    }
    if (a === 'edit') return this.beginEdit(id, 'end')
    if (a === 'copy') return void this.copy(b.text)
    if (a === 'below') {
      const nb = { id: uid(), text: '' }
      if (b.h && b.c) b.c = false
      bl.splice(i + 1, 0, nb)
      this.render()
      return this.beginEdit(nb.id, 'start')
    }
    store.snap()
    if (a === 'head') {
      b.h = !b.h
      delete b.c
      delete b.p
    }
    if (a === 'park') b.p = !b.p
    if (a === 'dup') {
      const c = { ...b, id: uid() }
      delete c.c
      bl.splice(i + 1, 0, c)
      this.fresh = c.id
    }
    if (a === 'join') {
      const n = bl[i + 1]
      if (n) {
        b.text = b.text + ' ' + n.text
        bl.splice(i + 1, 1)
        this.joined = b.id
        this.ui.toast(say('Joined', 'Verbunden'), true)
      }
    }
    if (a === 'split') {
      const parts = splitSentences(b.text)
      bl.splice(i, 1, ...parts.map((t, k) => ({ id: k ? uid() : b.id, text: t, ...(b.p ? { p: true } : {}) })))
      this.ui.toast(say(`Split into ${parts.length}`, `In ${parts.length} geteilt`), true)
    }
    if (a === 'fold') b.c = !b.c
    if (a === 'del') {
      let n = 1
      if (b.h && b.c) while (bl[i + n] && !bl[i + n].h) n++
      bl.splice(i, n)
      this.ui.toast(n > 1 ? say('Section deleted', 'Abschnitt gelöscht') : b.h ? say('Heading deleted', 'Überschrift gelöscht') : say('Deleted', 'Gelöscht'), true)
    }
    this.save()
    this.render()
  }
  moveUnit(id: string, dir: number) {
    const us = this.units()
    const i = us.findIndex((u) => u.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= us.length) return
    store.snap()
    ;[us[i], us[j]] = [us[j], us[i]]
    this.commitUnits(us)
    this.render()
    this.liOf(id)?.querySelector<HTMLElement>('.b')?.focus()
  }
  private commitUnits(us: Unit[]) {
    const m = new Map(store.doc().blocks.map((b) => [b.id, b]))
    store.doc().blocks = us.flatMap((u) => u.ids.map((x) => m.get(x)!))
    this.save()
  }

  /* ---------- holding: the action bar ---------- */
  hold(id: string) {
    if (this.E) this.endEdit()
    const li = this.liOf(id)
    if (!li) return
    this.release()
    this.held = id
    li.classList.add('held')
    this.ui.hold(id, li.querySelector<HTMLElement>('.b')!)
  }
  release() {
    if (!this.held) return
    this.held = null
    this.list.querySelectorAll('li.held').forEach((l) => l.classList.remove('held'))
    this.ui.release()
  }

  /* ---------- gestures ---------- */
  private bind() {
    const L = this.list
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => {
      L.addEventListener(t, f as EventListener, o)
      this.off.push(() => L.removeEventListener(t, f as EventListener, o))
    }
    const onWin = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => {
      window.addEventListener(t, f as EventListener, o)
      this.off.push(() => window.removeEventListener(t, f as EventListener, o))
    }
    let liveT = 0
    on('input', (e) => {
      if (this.E && e.target === this.E.el) {
        if (!store.blk(this.E.id)?.h) this.markPause(this.E.el, pauseOf(plain(this.E.el)))
        clearTimeout(liveT)
        liveT = window.setTimeout(() => {
          if (!this.E) return
          const b = store.blk(this.E.id)
          if (b) {
            b.text = plain(this.E.el)
            this.save()
            this.meta()
          }
        }, 250)
      }
    })
    on('focusout', (e) => {
      if (this.E && e.target === this.E.el && !this.E.keep) this.endEdit()
    })
    on('paste', (e) => {
      if (!this.E || PO) return
      e.preventDefault()
      document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '')
    })
    on('keydown', this.onKeydown)
    on('contextmenu', (e) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-id]')
      if (!li || li.classList.contains('editing')) return
      e.preventDefault()
      if (!coarse) {
        this.P = null
        this.hold(li.dataset.id!)
      }
    })
    const tm = (e: TouchEvent) => {
      if (this.P && (this.P.mode === 'lift' || this.P.mode === 'swipe')) e.preventDefault()
    }
    document.addEventListener('touchmove', tm, { passive: false })
    this.off.push(() => document.removeEventListener('touchmove', tm))

    on('pointerdown', (e) => {
      const t = e.target as HTMLElement
      if (e.button > 0 || this.P) return
      const li = t.closest<HTMLElement>('li[data-id]')
      if (!li || !t.closest('.b') || t.closest('.chev') || li.classList.contains('editing')) return
      const P = { li, id: li.dataset.id!, type: e.pointerType, x: e.clientX, y: e.clientY, cy: e.clientY, mode: 'press' } as Gesture
      this.P = P
      if (P.type !== 'mouse') {
        P.pt = window.setTimeout(() => this.P === P && P.mode === 'press' && li.classList.add('pressing'), T.pressIn)
        P.lt = window.setTimeout(() => this.lift(), T.lift)
      }
    })
    onWin('pointermove', (e) => {
      const P = this.P
      if (!P) return
      const dx = e.clientX - P.x
      const dy = e.clientY - P.y
      const dist = Math.hypot(dx, dy)
      if (P.mode === 'press') {
        if (P.type === 'mouse') {
          if (dist > T.mouseSlop) {
            if (this.E) this.endEdit()
            this.lift()
            this.beginDrag()
          }
          return
        }
        if (dist > T.tapSlop) {
          clearTimeout(P.pt)
          clearTimeout(P.lt)
          P.li.classList.remove('pressing')
          if (Math.abs(dx) > Math.abs(dy) * 1.4 && !P.li.classList.contains('h')) {
            P.mode = 'swipe'
            P.dir = dx < 0 ? 'l' : 'r'
            P.li.classList.add('swiping', 'sw' + P.dir)
            try {
              P.li.setPointerCapture(e.pointerId)
            } catch {}
          } else this.P = null
        }
        return
      }
      if (P.mode === 'swipe') {
        let tx = P.dir === 'l' ? Math.min(0, dx) : Math.max(0, dx)
        const a = Math.abs(tx)
        if (a > 110) tx = Math.sign(tx) * (110 + (a - 110) * 0.3)
        P.li.querySelector<HTMLElement>('.b')!.style.transform = `translateX(${tx}px)`
        const arm = a > T.swipe
        if (arm !== P.li.classList.contains('arm')) {
          P.li.classList.toggle('arm', arm)
          if (arm) buzz(8)
        }
        return
      }
      if (P.mode === 'lift') {
        P.cy = e.clientY
        if (!P.drag && dist > T.dragSlop) {
          this.release()
          this.beginDrag()
        }
        if (P.drag) {
          this.shake(e.clientX)
          if (this.P === P) this.update()
        }
      }
    })
    onWin('pointerup', () => this.end(false))
    onWin('touchend', () => {
      if (this.composeId && Date.now() - this.composeAt < 400) this.ui.compose(this.composeId)
      this.composeId = null
    })
    onWin('pointercancel', () => this.end(true))
    // Tap = edit in place. (On `click`, so that iOS lets the keyboard come up.)
    on('click', (e) => {
      const t = e.target as HTMLElement
      const c = t.closest('.chev')
      if (c) {
        const id = c.closest<HTMLElement>('li')!.dataset.id!
        if (this.E) this.endEdit()
        store.snap()
        const b = store.blk(id)!
        b.c = !b.c
        this.save()
        this.render()
        buzz(5)
        return
      }
      const li = t.closest<HTMLElement>('li[data-id]')
      if (!li || !t.closest('.b') || li.classList.contains('editing')) return
      if (Date.now() - this.noClick < 400) return
      if (this.held) {
        this.release()
        return
      }
      this.beginEdit(li.dataset.id!, 'point', e.clientX, e.clientY)
    })
    on('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('.chev')) e.preventDefault()
    })
    const sc = () => this.held && !this.P && this.release()
    this.scroller.addEventListener('scroll', sc, { passive: true })
    this.off.push(() => this.scroller.removeEventListener('scroll', sc))
  }

  private lift() {
    const P = this.P
    if (!P) return
    P.mode = 'lift'
    clearTimeout(P.pt)
    P.li.classList.remove('pressing')
    P.li.classList.add('lifted')
    buzz(10)
    this.noClick = Date.now()
    // The actions come when the finger lets go (see end): while it is down, the bubble is only
    // lifted, ready to be dragged, and nothing is drawn over the page under the finger.
  }
  private end(cancel: boolean) {
    const p = this.P
    if (!p) return
    clearTimeout(p.pt)
    clearTimeout(p.lt)
    p.li.classList.remove('pressing')
    if (p.mode === 'press') {
      this.P = null
      return
    }
    if (p.mode === 'swipe') {
      this.P = null
      this.noClick = Date.now()
      const bb = p.li.querySelector<HTMLElement>('.b')!
      p.li.classList.remove('swiping')
      if (p.li.classList.contains('arm') && !cancel) {
        bb.style.transform = ''
        p.li.classList.remove('arm', 'swl', 'swr')
        if (p.dir === 'l') {
          // Spring back in its own look first; then it turns parked (or back) in place.
          setTimeout(() => this.act('park', p.id), 320)
        } else {
          // To the right: into the message field, to rewrite it. Right away, in the gesture
          // itself, so a phone brings up its keyboard (touchend asks again, for Safari).
          this.composeAt = Date.now()
          this.composeId = p.id
          this.ui.compose(p.id)
        }
      } else {
        p.li.classList.remove('arm', 'swl', 'swr')
        bb.style.transform = ''
      }
      return
    }
    if (p.mode === 'lift') {
      if (p.drag) return this.drop()
      this.P = null
      this.noClick = Date.now()
      p.li.classList.remove('lifted')
      // Held and let go without moving: now its actions appear.
      if (!cancel && p.type !== 'mouse') this.hold(p.id)
    }
  }

  /**
   * While sorting a long piece, every fragment shrinks to one line, its first words and its last,
   * so more of the piece fits on the screen. The lifted fragment stays under the finger.
   */
  private shrinkAll(p: NonNullable<Editor['P']>) {
    const long = this.list.scrollHeight > this.scroller.clientHeight * 1.05
    const tall = p.li.offsetHeight > Math.min(160, innerHeight * 0.25)
    if (!long && !tall) return false
    for (const li of this.lis()) {
      const b = store.blk(li.dataset.id!)
      if (b && !b.h) {
        const [a, z] = ends(b.text)
        const bb = li.querySelector('.b')!
        bb.setAttribute('data-a', a)
        bb.setAttribute('data-z', z)
      }
    }
    this.list.classList.add('sorting')
    const r = p.li.getBoundingClientRect()
    this.scroller.scrollTop += r.top + r.height / 2 - p.cy
    return true
  }
  /** Back to full fragments, keeping the one just dropped where it is on the screen. */
  private settle(id: string, anchor: number) {
    const was = this.list.classList.contains('sorting')
    this.list.classList.remove('sorting')
    this.render()
    const li = was && this.liOf(id)
    if (li) this.scroller.scrollTop += li.getBoundingClientRect().top - anchor
  }

  private beginDrag() {
    const p = this.P!
    p.drag = true
    if (!this.shrinkAll(p) && p.li.offsetHeight > Math.min(200, innerHeight * 0.3)) p.li.classList.add('compact')
    p.items = this.lis()
    p.d = p.items.indexOf(p.li)
    p.t = p.d
    p.rects = p.items.map((x) => x.getBoundingClientRect())
    p.s0 = this.scroller.scrollTop
    const rd = p.rects[p.d]
    p.off = rd.top + rd.height / 2 - p.y
    if (Math.abs(p.off) < rd.height / 2) p.off = 0
    p.vy = 0
    p.rot = 0
    p.last = p.cy
    p.merge = null
    p.mc = null
    p.mAt = 0
    let g = 6
    for (let i = 1; i < p.rects.length; i++) g = Math.min(g, Math.max(0, p.rects[i].top - p.rects[i - 1].bottom))
    p.H = rd.height + Math.max(3, g)
    p.canMerge = !store.blk(p.id)!.h
    p.items.forEach((x, i) => i !== p.d && x.classList.add('shift'))
    p.li.classList.add('dragging')
    buzz(6)
    const loop = () => {
      const P = this.P
      if (!P || !P.drag) return
      const sr = this.scroller.getBoundingClientRect()
      const top = sr.top + 96
      const bot = innerHeight - this.ui.bottomInset() - 28
      let v = 0
      if (P.cy < top) v = -Math.min(16, (top - P.cy) / 3)
      else if (P.cy > bot) v = Math.min(16, (P.cy - bot) / 3)
      if (v) {
        const s = this.scroller.scrollTop
        this.scroller.scrollTop += v
        if (this.scroller.scrollTop !== s) this.update()
      }
      P.vy = P.vy * 0.8 + (P.cy - P.last) * 0.2
      P.last = P.cy
      const want = Math.max(-3, Math.min(3, P.vy * 0.35))
      P.rot += (want - P.rot) * 0.25
      this.paint()
      P.raf = requestAnimationFrame(loop)
    }
    p.raf = requestAnimationFrame(loop)
    this.update()
  }
  private paint() {
    const p = this.P!
    p.li.style.transform = `translate(${(p.shx ?? 0).toFixed(1)}px, ${p.dy}px) rotate(${p.rot.toFixed(2)}deg)`
  }
  private composeId: string | null = null
  private composeAt = 0
  /**
   * Shaking a fragment while it is dragged throws it away. Four quick turns left and right
   * (each over 22 px, within 1.2 s) do it; after two it turns red, as a warning.
   */
  private shake(x: number) {
    const p = this.P!
    const now = performance.now()
    if (p.sx == null) {
      p.sx = p.sa = x
      p.sd = 0
      p.turns = []
    }
    // The bubble follows the finger sideways a little, so the shake shows.
    p.shx = Math.max(-36, Math.min(36, (x - p.x) * 0.45))
    const prev = p.sx
    if (Math.abs(x - prev) < 3) return
    p.sx = x
    const dir = Math.sign(x - prev)
    if (p.sd && dir !== p.sd) {
      if (Math.abs(prev - p.sa!) > 22) p.turns!.push(now)
      p.sa = prev
    }
    p.sd = dir
    p.turns = p.turns!.filter((t) => now - t < 1200)
    const warn = p.turns.length >= 2
    if (warn !== p.li.classList.contains('shaky')) {
      p.li.classList.toggle('shaky', warn)
      if (warn) buzz(6)
    }
    if (p.turns.length >= 4) this.shakeOff()
  }
  private shakeOff() {
    const p = this.P!
    cancelAnimationFrame(p.raf!)
    clearTimeout(p.mt)
    this.setMerge(null)
    this.P = null
    this.noClick = Date.now()
    buzz([10, 30, 10, 30, 24])
    // Back to its place, nothing reordered, still red: then the question.
    this.list.classList.remove('sorting')
    this.render()
    void this.askDelete(p.id)
  }
  /** Delete after a yes. The fragment stays red while asked; it goes with a small poof. */
  async askDelete(id: string) {
    if (this.E) this.endEdit()
    this.release()
    this.liOf(id)?.classList.add('doomed')
    const yes = await this.ui.confirmDelete(id)
    const li = this.liOf(id)
    if (!yes) {
      li?.classList.remove('doomed')
      return
    }
    if (li && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      li.style.transition = 'transform .26s cubic-bezier(.5,0,.8,.4), opacity .26s'
      li.style.transform = 'scale(.2)'
      li.style.opacity = '0'
      await new Promise((r) => setTimeout(r, 260))
    }
    this.act('del', id)
  }
  private setMerge(i: number | null) {
    const p = this.P!
    if (p.merge === i) return
    if (p.merge != null) p.items[p.merge].classList.remove('target')
    p.merge = i
    p.li.classList.toggle('merging', i != null)
    if (i != null) {
      p.items[i].classList.add('target')
      buzz(12)
    }
  }
  private update() {
    const p = this.P!
    const ds = this.scroller.scrollTop - p.s0
    p.dy = p.cy - p.y + ds - p.off
    const rd = p.rects[p.d]
    const c = rd.top + rd.height / 2 + p.dy
    let pb = 0
    let pa = 0
    let cand: number | null = null
    p.rects.forEach((r, i) => {
      if (i === p.d) return
      const lo = r.top + r.height * 0.28
      const hi = r.top + r.height * 0.72
      if (i > p.d && c > hi) pb++
      else if (i < p.d && c < lo) pa++
      else if (c >= lo && c <= hi) cand = i
    })
    const t = p.d + pb - pa
    if (cand != null && (!p.canMerge || p.items[cand].classList.contains('h'))) cand = null
    if (cand !== p.mc || (cand != null && Math.abs(c - p.mAt) > T.mergeJitter)) {
      p.mc = cand
      p.mAt = c
      clearTimeout(p.mt)
      if (p.merge !== cand) this.setMerge(null)
      const k = cand
      if (k != null) p.mt = window.setTimeout(() => this.P === p && p.mc === k && this.setMerge(k), T.mergeDwell)
    }
    if (t !== p.t) {
      p.t = t
      buzz(3)
    }
    p.items.forEach((x, i) => {
      if (i === p.d) return
      let s = 0
      if (p.d < t && i > p.d && i <= t) s = -p.H
      if (p.d > t && i >= t && i < p.d) s = p.H
      x.style.transform = s ? `translateY(${s}px)` : ''
    })
    this.paint()
  }
  private drop() {
    const p = this.P!
    cancelAnimationFrame(p.raf!)
    clearTimeout(p.mt)
    this.noClick = Date.now()
    if (p.merge != null) {
      const tgt = p.items[p.merge]
      const tr = p.rects[p.merge]
      const rd = p.rects[p.d]
      const fy = tr.top + tr.height / 2 - (rd.top + rd.height / 2)
      p.li.classList.remove('dragging', 'lifted', 'merging')
      p.li.style.transition = `transform ${T.join}ms cubic-bezier(.4,0,.6,1),opacity ${T.join}ms`
      p.li.style.transform = `translateY(${fy}px) scale(.3)`
      p.li.style.opacity = '0'
      buzz([8, 40, 12])
      setTimeout(() => {
        const anchor = tgt.getBoundingClientRect().top
        this.P = null
        store.snap()
        const bl = store.doc().blocks
        const a = store.blk(p.id)!
        const b = store.blk(tgt.dataset.id!)!
        const [first, second] = store.idx(a.id) < store.idx(b.id) ? [a, b] : [b, a]
        b.text = first.text + (first.text && second.text ? ' ' : '') + second.text
        bl.splice(store.idx(a.id), 1)
        this.joined = b.id
        this.save()
        this.settle(b.id, anchor)
        this.ui.toast(say('Joined', 'Verbunden'), true)
      }, T.join)
      return
    }
    const { d, t, rects } = p
    const fin = t > d ? rects[t].bottom - rects[d].bottom : t < d ? rects[t].top - rects[d].top : 0
    p.li.classList.remove('dragging', 'lifted')
    p.li.style.transition = `transform ${T.drop}ms var(--spring)`
    p.li.style.transform = `translateY(${fin}px)`
    buzz(8)
    setTimeout(() => {
      const anchor = p.li.getBoundingClientRect().top
      this.P = null
      if (t !== d) {
        store.snap()
        const us = this.units()
        const [u] = us.splice(d, 1)
        us.splice(t, 0, u)
        this.commitUnits(us)
      }
      this.settle(p.id, anchor)
    }, T.drop * 0.7)
  }
}

/** Puts the text in, drawn: formatting, list bullets, pause marks (/ // ///) and [directions]. */
function showMarks(el: HTMLElement, text: string) {
  const segs = rich(text)
  if (isPlain(segs)) {
    if (el.textContent !== text || el.childElementCount) el.textContent = text
    return
  }
  el.textContent = ''
  for (const s of segs) {
    const cls = [s.k > 0 ? 'pm' : s.k === -1 ? 'dir' : s.k === -2 ? 'bul' : '', s.b ? 'fb' : '', s.i ? 'fi' : '', s.u ? 'fu' : ''].filter(Boolean).join(' ')
    if (!cls) {
      el.append(s.t)
      continue
    }
    const m = document.createElement('span')
    m.className = cls
    m.textContent = s.t
    if (s.k > 0) m.title = `${markSecs(s.k)} s`
    el.append(m)
  }
}

/**
 * A fragment's beginning and its last words. While sorting, the beginning is cut short to fit
 * one line and the last words always show: "Story: the camping trip wh… slept in the car."
 */
function ends(text: string): [string, string] {
  const w = text.trim().split(/\s+/)
  if (w.length <= 6) return [w.join(' '), '']
  return [w.slice(0, -3).join(' '), w.slice(-3).join(' ')]
}

/**
 * The text of an edited fragment, with its line breaks however the browser stored them:
 * a newline, a <br> (Safari, sometimes) or a new <div> or <p> (older browsers).
 */
function plain(root: Node): string {
  let out = ''
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out += (n as Text).data
    else if (n.nodeName === 'BR') out += '\n'
    else {
      const block = n.nodeName === 'DIV' || n.nodeName === 'P'
      if (block && out && !out.endsWith('\n')) out += '\n'
      n.childNodes.forEach(walk)
    }
  }
  root.childNodes.forEach(walk)
  // A lone trailing <br> is only the browser's placeholder for an empty last line.
  if (root instanceof Element && root.lastChild?.nodeName === 'BR' && out.endsWith('\n\n')) out = out.slice(0, -1)
  return out
}
