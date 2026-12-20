import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon,
  ArrowUp02Icon,
  BookOpen01Icon,
  Cancel01Icon,
  Copy01Icon,
  Delete02Icon,
  FileExportIcon,
  Heading01Icon,
  Menu01Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  TextIcon,
  Undo02Icon,
} from '@hugeicons/core-free-icons'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuCheckboxItem, GlassMenuItem, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { createConfirm, createDialogController, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'

import { Editor } from './editor'
import { store, splitSentences, words, dur, spoken } from './store'
import { asText, docx, fileName, saveFile } from './docx'
import { sky } from './sky'

const useStore = () => useSyncExternalStore(store.subscribe, store.version)

/* ---------- the speech menu, backup and help ---------- */
const confirmDelete = createConfirm()
const backupDialog = createDialogController()
const helpDialog = createDialogController()

async function copyText(text: string, ok: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(ok)
  } catch {
    toast.error('Copy was blocked', { description: 'Select the text and copy it by hand.' })
  }
}

async function exportWord() {
  const d = store.doc()
  const r = await saveFile(docx(d), fileName(d.title, 'docx'))
  if (r === 'saved') toast.success('Word file saved', { description: fileName(d.title, 'docx') })
}

function undo() {
  if (!store.undo()) toast('Nothing to undo')
}

function SpeechMenu() {
  useStore()
  useSyncExternalStore(sky.subscribe, () => `${sky.weatherOn()}${sky.label}`)
  const docs = [...store.state.docs].sort((a, b) => b.updated - a.updated)
  const cur = store.doc()
  return (
    <GlassMenu>
      <GlassButtonGroup size="lg" aria-label="Speeches menu">
        <GlassMenuTrigger asChild>
          <GlassButtonGroupItem aria-label="Speeches">
            <HugeiconsIcon icon={Menu01Icon} />
          </GlassButtonGroupItem>
        </GlassMenuTrigger>
      </GlassButtonGroup>
      <GlassMenuContent className="max-h-[70dvh] w-72 overflow-y-auto">
        <GlassMenuGroup>
          <GlassMenuLabel>Speeches</GlassMenuLabel>
          <GlassMenuRadioGroup value={cur.id} onValueChange={(v) => store.setCurrent(String(v))}>
            {docs.map((d) => (
              <GlassMenuRadioItem key={d.id} value={d.id}>
                <span className="truncate">{d.title || 'Untitled speech'}</span>
                <span className="ml-auto pl-3 text-[13px] font-normal opacity-60">{store.stats(d).time}</span>
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
        <GlassMenuSeparator />
        <GlassMenuItem
          onSelect={() => {
            store.newDoc()
            setTimeout(() => document.getElementById('title')?.focus(), 350)
          }}
        >
          New speech
        </GlassMenuItem>
        <GlassMenuItem onSelect={() => void exportWord()}>Save as Word</GlassMenuItem>
        <GlassMenuItem onSelect={() => void backupDialog.open()}>Backup and restore</GlassMenuItem>
        <GlassMenuItem onSelect={() => void helpDialog.open()}>Gestures</GlassMenuItem>
        <GlassMenuCheckboxItem value="weather" checked={sky.weatherOn()} onCheckedChange={(on) => sky.setWeather(Boolean(on))}>
          <span className="flex flex-col leading-tight">
            Sky follows the weather
            <span className="text-[12px] font-normal opacity-60">{sky.weatherOn() ? sky.label || 'Looking outside…' : 'Uses your rough location'}</span>
          </span>
        </GlassMenuCheckboxItem>
        <GlassMenuSeparator />
        <GlassMenuItem
          destructive
          onSelect={async () => {
            if (await confirmDelete()) {
              store.deleteDoc(cur.id)
              toast(`Deleted “${cur.title || 'Untitled speech'}”`, { action: { label: 'Undo', onAction: undo } })
            }
          }}
        >
          Delete this speech
        </GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}

function Dialogs() {
  const cur = store.doc()
  const backupRef = useRef<HTMLTextAreaElement>(null)
  const restore = () => {
    const n = store.restore(backupRef.current?.value ?? '')
    if (n < 0) toast.error('That isn’t a Timi backup', { description: 'Paste the whole text you copied with Copy Backup.' })
    else toast.success(`Added ${n} speech${n === 1 ? '' : 'es'}`)
  }
  return (
    <>
      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete “{cur.title || 'Untitled speech'}”?</GlassDialogTitle>
          <GlassDialogDescription>All its blocks go with it. You can undo it right after.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Delete
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog controller={backupDialog}>
        <GlassDialogContent>
          <GlassDialogTitle>Backup and Restore</GlassDialogTitle>
          <GlassDialogDescription>Your speeches live only on this device. Copy a backup to keep it safe or to move it to another device, and paste one here to add its speeches.</GlassDialogDescription>
            <textarea
              ref={backupRef}
              rows={3}
              aria-label="Backup to restore"
              placeholder="Paste a backup"
              className="mt-3 w-full resize-none rounded-2xl border border-black/10 bg-white/50 p-3 font-mono text-base text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/15 dark:bg-black/20 dark:text-white"
            />
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose onClick={() => void copyText(store.backup(), 'Backup copied')}>
                Copy Backup
              </GlassDialogClose>
              <GlassDialogClose variant="solid" onClick={restore}>
                Restore
              </GlassDialogClose>
            </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog controller={helpDialog}>
        <GlassDialogContent>
          <GlassDialogTitle>Gestures</GlassDialogTitle>
          <div className="min-h-0 overflow-y-auto">
            <dl className="mt-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-left text-[14px] leading-snug">
              {GESTURES.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="m-0 opacity-75">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose variant="solid">Done</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}

const GESTURES: [string, string][] = [
  ['Tap', 'Edit the bubble where it is.'],
  ['Return', 'Split it at the cursor. In an empty bubble, finish.'],
  ['Backspace', 'At the very start: join it to the one above.'],
  ['Hold', 'Lift it: actions appear above it.'],
  ['Hold and drag', 'Move it. The others make room.'],
  ['Drop onto', 'Pause over the middle of another bubble until it rings blue, then let go: they join.'],
  ['Swipe left', 'Delete.'],
  ['Swipe right', 'Park an idea: kept, but left out of the speech and its time.'],
  ['Heading arrow', 'Fold a section, then drag it as one piece.'],
  ['Computer', 'Click to edit, drag with the mouse, right-click for actions, ↑ ↓ at a bubble’s edge to move between bubbles, Ctrl+Z to undo.'],
]

/* ---------- the action bar over a held bubble ---------- */
function ActionBar({ id, rect, editor }: { id: string; rect: DOMRect; editor: Editor }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const bl = store.doc().blocks
  const i = store.idx(id)
  const b = bl[i]
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    const vh = visualViewport ? visualViewport.height : innerHeight
    const composer = document.getElementById('composer')?.offsetHeight ?? 70
    let top = rect.top - h - 12
    if (top < 76) top = rect.bottom + 12
    top = Math.max(76, Math.min(vh - composer - h - 24, top))
    const anchor = b?.h ? rect.left + rect.width / 2 - w / 2 : rect.right - w
    setPos({ left: Math.max(10, Math.min(innerWidth - w - 10, anchor)), top })
  }, [rect, b?.h])
  useEffect(() => {
    const away = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (ref.current?.contains(t) || t.closest('[data-glass-popup],[role="menu"]')) return
      editor.noClick = Date.now()
      editor.release()
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && editor.release()
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', esc)
    }
  }, [editor])
  if (!b) return null
  const act = (a: string) => editor.act(a, id)
  const canSplit = !b.h && splitSentences(b.text).length > 1
  const canJoin = !b.h && bl[i + 1] && !bl[i + 1].h
  return (
    <div ref={ref} className="actionbar fixed z-40" style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}>
      <GlassDropdownMenu>
        <GlassButtonGroup aria-label="Bubble actions" size="lg">
          {b.h ? (
            <>
              <GlassButtonGroupItem onClick={() => act('fold')}>{b.c ? 'Unfold' : 'Fold'}</GlassButtonGroupItem>
              <GlassButtonGroupItem onClick={() => act('edit')}>Rename</GlassButtonGroupItem>
            </>
          ) : (
            <>
              {canSplit && <GlassButtonGroupItem onClick={() => act('split')}>Split</GlassButtonGroupItem>}
              {canJoin && <GlassButtonGroupItem onClick={() => act('join')}>Join</GlassButtonGroupItem>}
              <GlassButtonGroupItem onClick={() => act('park')}>{b.p ? 'Unpark' : 'Park'}</GlassButtonGroupItem>
            </>
          )}
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem aria-label={b.h && b.c ? 'Delete section' : 'Delete'} className="text-red-600 dark:text-red-400" onClick={() => act('del')}>
            <HugeiconsIcon icon={Delete02Icon} />
          </GlassButtonGroupItem>
          <GlassDropdownMenuTrigger asChild>
            <GlassButtonGroupItem aria-label="More actions">
              <HugeiconsIcon icon={MoreHorizontalIcon} />
            </GlassButtonGroupItem>
          </GlassDropdownMenuTrigger>
        </GlassButtonGroup>
        <GlassDropdownMenuContent align="end">
          {!b.h && (
            <GlassDropdownMenuItem onSelect={() => act('edit')}>
              <HugeiconsIcon icon={TextIcon} /> Edit
            </GlassDropdownMenuItem>
          )}
          <GlassDropdownMenuItem onSelect={() => act('below')}>
            <HugeiconsIcon icon={Add01Icon} /> Add below
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem onSelect={() => act('head')}>
            <HugeiconsIcon icon={b.h ? TextIcon : Heading01Icon} /> {b.h ? 'Make normal text' : 'Make heading'}
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem onSelect={() => act('dup')}>
            <HugeiconsIcon icon={Copy01Icon} /> Duplicate
          </GlassDropdownMenuItem>
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem onSelect={() => act('copy')}>
            <HugeiconsIcon icon={Copy01Icon} /> Copy text
          </GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    </div>
  )
}

/* ---------- reading and rehearsing ---------- */
function ReadView({ onClose }: { onClose: () => void }) {
  const d = store.doc()
  const w = d.blocks.filter(spoken).reduce((a, b) => a + words(b.text), 0)
  const [ms, setMs] = useState(0)
  const [run, setRun] = useState(false)
  useEffect(() => {
    if (!run) return
    const start = Date.now() - ms
    const iv = setInterval(() => setMs(Date.now() - start), 250)
    return () => clearInterval(iv)
  }, [run])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [onClose])
  const s = Math.floor(ms / 1000)
  const shown = d.blocks.filter((b) => !b.p)
  return (
    <div className="readview fixed inset-0 z-30 overflow-y-auto" role="dialog" aria-modal="true" aria-label={`Read ${d.title || 'speech'}`}>
      <div className="sticky top-0 z-10 flex items-center gap-2 px-3 pt-[calc(10px+env(safe-area-inset-top))] pb-3">
        <GlassButton size="lg" material="tinted" className="w-12 !px-0" aria-label="Close" onClick={onClose} icon={<HugeiconsIcon icon={Cancel01Icon} />} />
        <div className="flex-1" />
        <GlassButtonGroup size="lg" aria-label="Share">
          <GlassButtonGroupItem aria-label="Copy as text" onClick={() => void copyText(asText(d), 'Speech copied as text')}>
            <HugeiconsIcon icon={Copy01Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem onClick={() => void exportWord()}>
            <HugeiconsIcon icon={FileExportIcon} /> Word
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>
      <article className="mx-auto max-w-[680px] px-6 pb-[calc(140px+env(safe-area-inset-bottom))]">
        <h1 className="m-0 font-round text-[34px] leading-[1.1] font-extrabold tracking-tight">{d.title || 'Untitled speech'}</h1>
        <p className="mt-2 mb-8 text-[15px] text-[var(--mute)]">
          {w} words · aim for about {dur(w)}
        </p>
        {!shown.length && <p className="text-[var(--mute)]">Nothing here yet.</p>}
        {shown.map((b) =>
          b.h ? (
            <h2 key={b.id} className="mt-9 mb-2 font-round text-[15px] font-extrabold text-[#1a6cff]">
              {b.text}
            </h2>
          ) : (
            <p key={b.id} className="mt-0 mb-4 text-[20px] leading-[1.6] whitespace-pre-wrap">
              {b.text}
            </p>
          ),
        )}
      </article>
      <div className="fixed inset-x-0 bottom-[calc(12px+env(safe-area-inset-bottom))] z-10 flex justify-center">
        <div className="panel flex items-center gap-3 rounded-full py-1.5 pr-1.5 pl-5">
          <span className="font-round text-[26px] font-extrabold tabular-nums" aria-live="off">
            {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
          </span>
          <span className="text-[13px] text-[var(--mute)]">of ≈{dur(w)}</span>
          <GlassButton
            size="md"
            material="tinted"
            className="bg-[#1a6cff] text-white"
            icon={<HugeiconsIcon icon={run ? PauseIcon : PlayIcon} />}
            iconPosition="start"
            onClick={() => setRun((r) => !r)}
          >
            {run ? 'Pause' : ms ? 'Resume' : 'Rehearse'}
          </GlassButton>
          {ms > 0 && !run && (
            <GlassButton size="md" material="tinted" onClick={() => setMs(0)}>
              Reset
            </GlassButton>
          )}
        </div>
      </div>
    </div>
  )
}

/* The speech's title: an editable heading, not a form field, so iOS offers no contact
   autofill and no field-to-field bar. Plain text only; Return finishes. */
function TitleField({ editor }: { editor: Editor | null }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const d = store.doc()
  useLayoutEffect(() => {
    const el = ref.current!
    if (document.activeElement !== el && el.textContent !== d.title) el.textContent = d.title
  })
  return (
    <h1
      id="title"
      ref={ref}
      role="textbox"
      aria-label="Speech title"
      aria-placeholder="Untitled speech"
      data-empty={d.title ? undefined : ''}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      enterKeyHint="done"
      tabIndex={0}
      onFocus={() => {
        editor?.endEdit()
        store.snap()
      }}
      onInput={(e) => {
        const t = (e.currentTarget.textContent ?? '').replace(/\s*\n\s*/g, ' ')
        const doc = store.doc()
        doc.title = t
        store.save()
      }}
      onBlur={(e) => {
        const doc = store.doc()
        doc.title = doc.title.trim()
        e.currentTarget.textContent = doc.title
        store.save()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
      onPaste={(e) => {
        e.preventDefault()
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '))
      }}
    />
  )
}

/* ---------- the app ---------- */
export default function App() {
  useStore()
  const d = store.doc()
  const stats = store.stats(d)
  const listRef = useRef<HTMLUListElement>(null)
  const scrollerRef = useRef<HTMLElement>(null)
  const composerRef = useRef<HTMLElement>(null)
  const msgRef = useRef<HTMLTextAreaElement>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [held, setHeld] = useState<{ id: string; rect: DOMRect } | null>(null)
  const [reading, setReading] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [msg, setMsg] = useState(() => sessionStorage.getItem('timi.draft') ?? '')
  const [heading, setHeading] = useState(false)
  const coarse = matchMedia('(pointer:coarse)').matches

  useEffect(() => {
    const e = new Editor(listRef.current!, scrollerRef.current!, {
      hold: (id, el) => setHeld({ id, rect: el.getBoundingClientRect() }),
      release: () => setHeld(null),
      toast: (m, u) => (u ? toast(m, { action: { label: 'Undo', onAction: undo } }) : toast(m)),
      bottomInset: () => (composerRef.current?.offsetHeight ?? 70) + 10 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb')) || 0),
    })
    setEditor(e)
    return () => e.destroy()
  }, [])

  useEffect(() => sky.subscribe(() => sky.message && toast(sky.message)), [])

  // Keep the composer above the on-screen keyboard.
  useEffect(() => {
    const vv = visualViewport
    if (!vv) return
    const kb = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`)
    vv.addEventListener('resize', kb)
    vv.addEventListener('scroll', kb)
    return () => {
      vv.removeEventListener('resize', kb)
      vv.removeEventListener('scroll', kb)
    }
  }, [])

  // Grow the message field with its text, and keep an unsent draft across reloads.
  useLayoutEffect(() => {
    const t = msgRef.current!
    t.style.height = 'auto'
    t.style.height = `${Math.min(t.scrollHeight + 2, innerHeight * 0.36)}px`
    document.documentElement.style.setProperty('--fh', `${composerRef.current!.offsetHeight}px`)
    sessionStorage.setItem('timi.draft', msg)
  }, [msg])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const a = document.activeElement
      const typing = editor?.E || a === msgRef.current || (a as HTMLElement)?.id === 'title' || a?.tagName === 'TEXTAREA'
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) {
        e.preventDefault()
        undo()
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [editor])

  const send = () => {
    const t = msg.trim()
    if (!t || !editor) return
    if (editor.E) editor.endEdit()
    store.snap()
    const b = { id: Math.random().toString(36).slice(2, 10), text: t, ...(heading ? { h: true } : {}) }
    store.doc().blocks.push(b)
    editor.quiet = true
    store.save()
    editor.quiet = false
    editor.added(b.id, false)
    setMsg('')
    setHeading(false)
  }

  return (
    <>
      <div className="backdrop" aria-hidden="true" />
      <div className="weather" aria-hidden="true" />
      <main id="scroller" ref={scrollerRef} onScroll={(e) => setScrolled((e.currentTarget as HTMLElement).scrollTop > 70)}>
        <div className="wrap">
          <section className="hero">
            <TitleField editor={editor} />
            <p className="stats">
              {stats.blocks} block{stats.blocks === 1 ? '' : 's'} · {stats.words} words · about {stats.time}
              {stats.parked ? ` · ${stats.parked} parked` : ''}
            </p>
          </section>
          <ul id="list" ref={listRef} aria-label="Blocks" />
        </div>
      </main>
      <div className="edge" aria-hidden="true" />

      <nav className="topbar">
        <SpeechMenu />
        <div className={`mini ${scrolled ? 'on' : ''}`} aria-hidden={!scrolled}>
          <span className="panel">{d.title || 'Untitled speech'}</span>
        </div>
        <GlassButtonGroup size="lg" aria-label="Speech">
          <GlassButtonGroupItem aria-label="Undo" onClick={undo}>
            <HugeiconsIcon icon={Undo02Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="Read and rehearse" onClick={() => (editor?.endEdit(), setReading(true))}>
            <HugeiconsIcon icon={BookOpen01Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </nav>

      <footer id="composer" ref={composerRef} className="panel">
        <GlassButton
          size="md"
          material="tinted"
          className={`w-10 !px-0 ${heading ? 'bg-[#1a6cff] text-white' : ''}`}
          aria-label="Send as section heading"
          aria-pressed={heading}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setHeading((h) => !h)}
          icon={<HugeiconsIcon icon={Heading01Icon} />}
        />
        <textarea
          id="msg"
          ref={msgRef}
          rows={1}
          value={msg}
          aria-label="New block"
          autoComplete="off"
          placeholder={heading ? 'Section heading' : 'Message to yourself'}
          onChange={(e) => setMsg(e.target.value)}
          onFocus={() => editor?.endEdit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <GlassButton
          size="md"
          material="tinted"
          className="w-10 !px-0 bg-[#1a6cff] text-white"
          aria-label="Send"
          disabled={!msg.trim()}
          onPointerDown={(e) => e.preventDefault()}
          onClick={send}
          icon={<HugeiconsIcon icon={ArrowUp02Icon} />}
        />
      </footer>

      {held && editor && <ActionBar key={held.id} id={held.id} rect={held.rect} editor={editor} />}
      {reading && <ReadView onClose={() => setReading(false)} />}
      <Dialogs />
      <GlassToaster side="top" align="center" title="Timi" />
    </>
  )
}
