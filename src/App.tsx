import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon,
  ArrowUp02Icon,
  BookOpen01Icon,
  Cancel01Icon,
  Copy01Icon,
  Search01Icon,
  Delete02Icon,
  FileExportIcon,
  Heading01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  PencilEdit02Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  TextIcon,
  Undo02Icon,
} from '@hugeicons/core-free-icons'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuCheckboxItem, GlassMenuItem, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuSub, GlassMenuSubContent, GlassMenuSubTrigger, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { createConfirm, createDialogController, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'

import { Editor } from './editor'
import { store, splitSentences, words, dur, spoken, type Block, type Doc } from './store'
import { versions } from './versions'
import { fold, marks, search, terms, type Hit } from './search'
import { asText, docx, fileName, saveFile } from './docx'
import { MOODS, sky, type MoodId } from './sky'

const useStore = () => useSyncExternalStore(store.subscribe, store.version)

/* ---------- menus, backup and help ---------- */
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

function WeatherItem() {
  useSyncExternalStore(sky.subscribe, () => `${sky.weatherOn()}${sky.label}`)
  return (
    <GlassMenuCheckboxItem value="weather" checked={sky.weatherOn()} onCheckedChange={(on) => sky.setWeather(Boolean(on))}>
      <span className="flex flex-col leading-tight">
        Sky follows the weather
        <span className="text-[12px] font-normal opacity-60">{sky.weatherOn() ? sky.label || 'Looking outside…' : 'Uses your rough location'}</span>
      </span>
    </GlassMenuCheckboxItem>
  )
}

function TiltItem() {
  return (
    <GlassMenuCheckboxItem value="tilt" checked={sky.tiltOn()} onCheckedChange={(on) => void sky.setTilt(Boolean(on))}>
      <span className="flex flex-col leading-tight">
        Tilt moves the sky
        <span className="text-[12px] font-normal opacity-60">Uses the motion sensor</span>
      </span>
    </GlassMenuCheckboxItem>
  )
}

/** The welcome screen's menu: things about Timi as a whole. */
function HomeMenu({ onNew, onSample }: { onNew: () => void; onSample: () => void }) {
  useSyncExternalStore(sky.subscribe, () => `${sky.mood()}${sky.tiltOn()}`)
  return (
    <GlassMenu tempo="quick">
      <GlassButtonGroup size="lg" aria-label="Timi">
        <GlassMenuTrigger asChild>
          <GlassButtonGroupItem aria-label="More">
            <HugeiconsIcon icon={MoreHorizontalIcon} />
          </GlassButtonGroupItem>
        </GlassMenuTrigger>
        <GlassButtonGroupItem aria-label="New piece" onClick={onNew}>
          <HugeiconsIcon icon={PencilEdit02Icon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <GlassMenuContent align="end" className="max-h-[80dvh] w-72 overflow-y-auto">
        <GlassMenuItem onSelect={onSample}>Sample piece to try things on</GlassMenuItem>
        <GlassMenuItem onSelect={() => void helpDialog.open()}>Gestures</GlassMenuItem>
        <GlassMenuItem onSelect={() => void backupDialog.open()}>Backup and restore</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuSub>
          <GlassMenuSubTrigger>Background</GlassMenuSubTrigger>
          <GlassMenuSubContent className="w-64">
            <GlassMenuRadioGroup value={sky.mood()} onValueChange={(v) => sky.setMood(v as MoodId)}>
              {MOODS.map((m) => (
                <GlassMenuRadioItem key={m.id} value={m.id} closeOnSelect={false}>
                  {m.name}
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
            <GlassMenuSeparator />
            <WeatherItem />
            {sky.tiltAvailable() && <TiltItem />}
          </GlassMenuSubContent>
        </GlassMenuSub>
      </GlassMenuContent>
    </GlassMenu>
  )
}

/** Inside a piece: undo, read, and the piece's own actions. */
function PieceBar({ onRead, onDeleted, onVersions }: { onRead: () => void; onDeleted: () => void; onVersions: () => void }) {
  const cur = store.doc()
  return (
    <GlassMenu tempo="quick">
      <GlassButtonGroup size="lg" aria-label="Piece">
        <GlassButtonGroupItem aria-label="Undo" onClick={undo}>
          <HugeiconsIcon icon={Undo02Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label="Read and rehearse" onClick={onRead}>
          <HugeiconsIcon icon={BookOpen01Icon} />
        </GlassButtonGroupItem>
        <GlassMenuTrigger asChild>
          <GlassButtonGroupItem aria-label="More">
            <HugeiconsIcon icon={MoreHorizontalIcon} />
          </GlassButtonGroupItem>
        </GlassMenuTrigger>
      </GlassButtonGroup>
      <GlassMenuContent align="end" className="w-64">
        <GlassMenuItem onSelect={onVersions}>Versions</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={() => void exportWord()}>Save as Word</GlassMenuItem>
        <GlassMenuItem onSelect={() => void copyText(asText(store.doc()), 'Copied as text')}>Copy as text</GlassMenuItem>
        <GlassMenuItem onSelect={() => void helpDialog.open()}>Gestures</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem
          destructive
          onSelect={async () => {
            if (await confirmDelete()) {
              const name = cur.title || 'Untitled'
              store.deleteDoc(cur.id)
              onDeleted()
              toast(`Deleted “${name}”`, { action: { label: 'Undo', onAction: undo } })
            }
          }}
        >
          Delete this piece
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
    else toast.success(`Added ${n} piece${n === 1 ? '' : 's'}`)
  }
  return (
    <>
      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete “{cur.title || 'Untitled'}”?</GlassDialogTitle>
          <GlassDialogDescription>All its fragments go with it. You can undo it right after.</GlassDialogDescription>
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
          <GlassDialogDescription>Everything you write lives only on this device. Copy a backup to keep it safe or to move it to another device, and paste one here to add its pieces.</GlassDialogDescription>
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
  ['Tap', 'Edit the fragment where it is.'],
  ['Return', 'A new line. Return twice splits the fragment there.'],
  ['Backspace', 'At the very start: join it to the one above.'],
  ['Hold', 'Lift it: actions appear above it.'],
  ['Hold and drag', 'Move it. The others make room.'],
  ['Drop onto', 'Pause over the middle of another fragment until it rings blue, then let go: they join.'],
  ['Swipe left', 'Delete.'],
  ['Swipe right', 'Park an idea: kept, but left out of the piece and its time.'],
  ['Heading arrow', 'Fold a section, then drag it as one piece.'],
  ['Computer', 'Click to edit, drag with the mouse, right-click for actions, ↑ ↓ at a fragment’s edge to move between fragments, Ctrl+Z to undo.'],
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
    // With the keyboard open, Safari shifts what you see by the visual viewport's offset.
    const vv = visualViewport
    const vTop = vv ? vv.offsetTop : 0
    const vh = vv ? vv.height : innerHeight
    const composer = document.getElementById('composer')?.offsetHeight ?? 70
    const minTop = vTop + 76
    const maxTop = vTop + vh - composer - h - 24
    let top = rect.top - h - 12
    if (top < minTop) top = rect.bottom + 12
    top = Math.max(minTop, Math.min(maxTop, top))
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
        <GlassButtonGroup aria-label="Fragment actions" size="lg">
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
  const [leaving, setLeaving] = useState(false)
  const close = () => {
    setLeaving(true)
    setTimeout(onClose, 280)
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [])
  const s = Math.floor(ms / 1000)
  const shown = d.blocks.filter((b) => !b.p)
  return (
    <div className={`readview fixed inset-0 z-30 overflow-y-auto ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label={`Read ${d.title || 'Untitled'}`}>
      <div className="readbar">
        <button type="button" className="pill icon" aria-label="Close" onClick={close}>
          <HugeiconsIcon icon={Cancel01Icon} />
        </button>
        <div className="flex-1" />
        <button type="button" className="pill icon" aria-label="Copy as text" onClick={() => void copyText(asText(d), 'Copied as text')}>
          <HugeiconsIcon icon={Copy01Icon} />
        </button>
        <button type="button" className="pill" onClick={() => void exportWord()}>
          <HugeiconsIcon icon={FileExportIcon} /> Word
        </button>
      </div>
      <article className="mx-auto max-w-[680px] px-6 pb-[calc(140px+env(safe-area-inset-bottom))]">
        <h1 className="m-0 font-round text-[34px] leading-[1.1] font-extrabold tracking-tight">{d.title || 'Untitled'}</h1>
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
          <button type="button" className="pill blue" onClick={() => setRun((r) => !r)}>
            <HugeiconsIcon icon={run ? PauseIcon : PlayIcon} />
            {run ? 'Pause' : ms ? 'Resume' : 'Rehearse'}
          </button>
          {ms > 0 && !run && (
            <button type="button" className="pill" onClick={() => setMs(0)}>
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- versions: a time machine for the piece ---------- */
function stamp(t: number) {
  const d = new Date(t)
  const now = new Date()
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (days === 0) return `Today, ${time}`
  if (days === 1) return `Yesterday, ${time}`
  if (days < 7) return `${d.toLocaleDateString(undefined, { weekday: 'long' })}, ${time}`
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })}, ${time}`
}

function Versions({ onClose }: { onClose: () => void }) {
  const d = store.doc()
  const list = versions.of(d.id)
  const sig = (bl: Block[]) => JSON.stringify(bl.map((b) => [b.text, b.h, b.p]))
  // Every version that differs from what is there now, and Now itself at the end.
  const stops = [...list.filter((v) => sig(v.blocks) !== sig(d.blocks) || v.title !== d.title), { t: Date.now(), title: d.title, blocks: d.blocks, now: true as const }]
  const [i, setI] = useState(Math.max(0, stops.length - 2))
  const [dir, setDir] = useState<'back' | 'fwd'>('back')
  const [leaving, setLeaving] = useState(false)
  const v = stops[i]
  const isNow = 'now' in v
  const nowTexts = new Set(d.blocks.map((b) => b.text))
  const thenTexts = new Set(v.blocks.map((b) => b.text))
  const gone = v.blocks.filter((b) => !nowTexts.has(b.text)).length
  const added = d.blocks.filter((b) => !thenTexts.has(b.text)).length
  const w = v.blocks.filter(spoken).reduce((a, b) => a + words(b.text), 0)
  const close = () => {
    setLeaving(true)
    setTimeout(onClose, 280)
  }
  const go = (k: number) => {
    const n = Math.max(0, Math.min(stops.length - 1, k))
    if (n === i) return
    setDir(n < i ? 'back' : 'fwd')
    setI(n)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowLeft') go(i - 1)
      if (e.key === 'ArrowRight') go(i + 1)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const restore = () => {
    store.restoreVersion(d.id, v)
    toast(`Back to ${stamp(v.t).toLowerCase().startsWith('today') ? 'the version from ' + stamp(v.t).slice(7) : stamp(v.t)}`, { action: { label: 'Undo', onAction: undo } })
    close()
  }
  return (
    <div className={`tm fixed inset-0 z-30 ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label="Versions">
      <div className="readbar">
        <button type="button" className="pill icon" aria-label="Close" onClick={close}>
          <HugeiconsIcon icon={Cancel01Icon} />
        </button>
        <b className="tm-head">Versions</b>
        <div className="w-10" />
      </div>
      <div className="tm-stage">
        {i > 0 && <div className="tm-ghost g2" aria-hidden="true" />}
        {i > 0 && <div className="tm-ghost g1" aria-hidden="true" />}
        <article key={i} className={`tm-card ${dir}`} aria-live="polite">
          <h2 className="tm-title">{v.title || 'Untitled'}</h2>
          {!v.blocks.length && <p className="tm-empty">Empty</p>}
          {v.blocks.map((b, k) =>
            b.h ? (
              <h3 key={k} className="tm-h">
                {b.text}
              </h3>
            ) : (
              <p key={k} className={`tm-f ${b.p ? 'parked' : ''} ${!isNow && !nowTexts.has(b.text) ? 'only' : ''}`}>
                {b.text}
              </p>
            ),
          )}
        </article>
      </div>
      <div className="tm-foot panel">
        <div className="tm-when">
          <b>{isNow ? 'Now' : stamp(v.t)}</b>
          <span>
            {v.blocks.filter((b) => !b.h).length} fragments · {w} words
            {!isNow && (gone || added) ? ` · ${gone ? `${gone} not in your text now` : ''}${gone && added ? ', ' : ''}${added ? `${added} added since` : ''}` : ''}
          </span>
        </div>
        <div className="tm-scrub">
          <button type="button" className="pill icon" aria-label="Earlier" disabled={i === 0} onClick={() => go(i - 1)}>
            <HugeiconsIcon icon={ArrowLeft01Icon} />
          </button>
          <input
            type="range"
            className="tm-range"
            min={0}
            max={stops.length - 1}
            step={1}
            value={i}
            aria-label="Point in time"
            aria-valuetext={isNow ? 'Now' : stamp(v.t)}
            onChange={(e) => go(Number(e.target.value))}
            style={{ ['--p' as string]: `${stops.length > 1 ? (i / (stops.length - 1)) * 100 : 100}%` }}
          />
          <button type="button" className="pill icon" aria-label="Later" disabled={isNow} onClick={() => go(i + 1)}>
            <HugeiconsIcon icon={ArrowRight01Icon} />
          </button>
        </div>
        {stops.length < 2 ? (
          <p className="tm-note">No earlier versions yet. They appear as you write: one for every pause in your edits, kept on this device.</p>
        ) : (
          <button type="button" className="pill blue wide" disabled={isNow} onClick={restore}>
            {isNow ? 'This is your piece now' : 'Restore this version'}
          </button>
        )}
      </div>
    </div>
  )
}

/* The piece's title: an editable heading, not a form field, so iOS offers no contact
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
      aria-label="Title"
      aria-placeholder="Untitled"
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

/** Each screen paints its own sky, so one can slide over the other without showing through. */
const SkyLayers = () => (
  <>
    <div className="backdrop" aria-hidden="true" />
    <div className="weather" aria-hidden="true" />
  </>
)

/* ---------- search and the / menu ---------- */
function Marked({ text, ts, window }: { text: string; ts: string[]; window?: number }) {
  return (
    <>
      {marks(text, ts, window).map(([t, on], k) => (on ? <mark key={k}>{t}</mark> : <span key={k}>{t}</span>))}
    </>
  )
}

function hitKind(h: Hit) {
  if (!h.block) return 'Title'
  if (h.earlier) return `Earlier version · ${when(h.earlier)}`
  if (h.block.h) return 'Section'
  if (h.block.p) return 'Parked'
  return ''
}

function Results({ q, onOpenAt }: { q: string; onOpenAt: (h: Hit) => void }) {
  const ts = terms(q)
  const hits = search(q)
  if (!hits.length)
    return (
      <div className="home-empty">
        <b>Nothing found</b>
        <span>No piece, fragment or earlier version contains “{q.trim()}”.</span>
      </div>
    )
  return (
    <ul className="rows results" aria-label={`${hits.length} results`}>
      {hits.map((h, k) => (
        <li key={k} className="row" tabIndex={0} role="link" onClick={() => onOpenAt(h)} onKeyDown={(e) => e.key === 'Enter' && onOpenAt(h)}>
          <div className="row-in">
            <div className="row-top">
              <b>{h.block ? h.doc.title || 'Untitled' : <Marked text={h.doc.title} ts={ts} />}</b>
              <time>{hitKind(h)}</time>
            </div>
            {h.block && (
              <p className={h.block.p || h.earlier ? 'dim' : ''}>
                <Marked text={h.block.text} ts={ts} />
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

type Cmd = { id: string; label: string; hint?: string; run: () => void }

/**
 * The / menu: commands, and fragments from every piece, found as you type after the slash.
 * ↑ ↓ to move, Return or Tab to choose, Escape to close.
 */
function useSlash(msg: string, commands: Cmd[], onFragment: (h: Hit) => void, exclude?: string) {
  const open = msg.startsWith('/')
  const q = open ? msg.slice(1) : ''
  const ts = terms(q)
  const cmds = open ? commands.filter((c) => !ts.length || ts.every((t) => fold(c.label + ' ' + (c.hint ?? '')).includes(t))) : []
  const frags = open && ts.length ? search(q, 30).filter((h) => h.block && !(h.doc.id === exclude && !h.earlier)).slice(0, 8) : []
  const items: ({ kind: 'cmd'; c: Cmd } | { kind: 'frag'; h: Hit })[] = [...cmds.map((c) => ({ kind: 'cmd' as const, c })), ...frags.map((h) => ({ kind: 'frag' as const, h }))]
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [q])
  const pick = (k: number) => {
    const it = items[k]
    if (!it) return
    if (it.kind === 'cmd') it.c.run()
    else onFragment(it.h)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return false
    if (e.key === 'ArrowDown') setActive((a) => Math.min(items.length - 1, a + 1))
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if ((e.key === 'Enter' || e.key === 'Tab') && items.length && !e.nativeEvent.isComposing) pick(active)
    else return false
    e.preventDefault()
    return true
  }
  const menu = open ? (
    <div className="slash" role="listbox" aria-label="Commands and fragments" onPointerDown={(e) => e.preventDefault()}>
      {cmds.length > 0 && <div className="slash-label">Commands</div>}
      {items.map((it, k) =>
        it.kind === 'cmd' ? (
          <div key={it.c.id} role="option" aria-selected={k === active} className={`slash-item ${k === active ? 'on' : ''}`} onClick={() => pick(k)} onPointerEnter={() => setActive(k)}>
            <span className="slash-cmd">/{it.c.label}</span>
            {it.c.hint && <span className="slash-hint">{it.c.hint}</span>}
          </div>
        ) : (
          [
            k === cmds.length && <div key="fl" className="slash-label">From your pieces</div>,
          <div key={'f' + k} role="option" aria-selected={k === active} className={`slash-item frag ${k === active ? 'on' : ''}`} onClick={() => pick(k)} onPointerEnter={() => setActive(k)}>
            <span className="slash-from">
              {it.h.doc.title || 'Untitled'}
              {hitKind(it.h) ? ` · ${hitKind(it.h)}` : ''}
            </span>
            <span className="slash-text">
              <Marked text={it.h.block!.text} ts={ts} window={110} />
            </span>
          </div>,
          ]
        ),
      )}
      {!items.length && <div className="slash-none">Nothing for “{q}”</div>}
      {!ts.length && <div className="slash-tip">Type after the slash to find fragments in all your pieces.</div>}
    </div>
  ) : null
  return { open, menu, onKey }
}

/* ---------- the welcome screen: every piece, newest first ---------- */
function when(t: number) {
  const d = new Date(t)
  const now = new Date()
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  if (Date.now() - t < 6e4) return 'Now'
  if (days === 0) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (days === 1) return 'Yesterday'
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' })
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
}

function greeting() {
  const now = new Date()
  const h = now.getHours()
  const part = h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'night'
  return `${now.toLocaleDateString('en', { weekday: 'long' })} ${part}`
}

function Row({ d, onOpen }: { d: Doc; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLLIElement>(null)
  const st = store.stats(d)
  const first = d.blocks.find((b) => !b.h && !b.p) ?? d.blocks[0]
  const g = useRef<{ x: number; y: number; dx: number; on: boolean; id: number } | null>(null)
  const set = (dx: number, anim = false) => {
    const el = ref.current!.firstElementChild as HTMLElement
    el.style.transition = anim ? 'transform .45s var(--spring)' : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
    ref.current!.classList.toggle('arm', dx < -90)
    ref.current!.classList.toggle('swiping', dx !== 0)
  }
  return (
    <li
      ref={ref}
      className="row"
      onPointerDown={(e) => (g.current = { x: e.clientX, y: e.clientY, dx: 0, on: false, id: e.pointerId })}
      onPointerMove={(e) => {
        const p = g.current
        if (!p || p.id !== e.pointerId) return
        const dx = e.clientX - p.x
        if (!p.on) {
          if (Math.abs(e.clientY - p.y) > 10) return void (g.current = null)
          if (dx > -12) return
          p.on = true
          ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        }
        p.dx = Math.min(0, dx)
        set(p.dx < -90 ? -90 + (p.dx + 90) * 0.5 - 0 : p.dx)
      }}
      onPointerUp={() => {
        const p = g.current
        g.current = null
        if (!p) return
        if (!p.on) return onOpen(d.id)
        if (p.dx < -90) {
          set(-innerWidth, true)
          setTimeout(() => {
            store.deleteDoc(d.id)
            store.prune()
            toast(`Deleted “${d.title || 'Untitled'}”`, { action: { label: 'Undo', onAction: undo } })
          }, 240)
        } else set(0, true)
      }}
      onPointerCancel={() => ((g.current = null), set(0, true))}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(d.id))}
      tabIndex={0}
      role="link"
      aria-label={`${d.title || 'Untitled'}, ${st.blocks} fragments, ${when(d.updated)}`}
    >
      <div className="row-in">
        <div className="row-top">
          <b>{d.title || 'Untitled'}</b>
          <time>{when(d.updated)}</time>
        </div>
        <p>{first ? first.text : 'Empty'}</p>
        <small>
          {st.blocks} fragment{st.blocks === 1 ? '' : 's'} · about {st.time}
        </small>
      </div>
      <span className="row-del" aria-hidden="true">
        <HugeiconsIcon icon={Delete02Icon} />
      </span>
    </li>
  )
}

function Home({ onOpen, onOpenAt, onNew, onSample, active, q, setQ }: { onOpen: (id: string) => void; onOpenAt: (h: Hit) => void; onNew: (text?: string) => void; onSample: () => void; active: boolean; q: string; setQ: (q: string) => void }) {
  useStore()
  useSyncExternalStore(sky.subscribe, () => sky.label)
  const docs = store.state.docs.filter((d) => d.blocks.length || d.title.trim()).sort((a, b) => b.updated - a.updated)
  const [msg, setMsg] = useState('')
  const ta = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const t = ta.current!
    t.style.height = 'auto'
    t.style.height = `${Math.min(t.scrollHeight + 2, innerHeight * 0.3)}px`
  }, [msg])
  const start = () => {
    const t = msg.trim()
    if (!t) return
    setMsg('')
    ta.current?.blur()
    onNew(t)
  }
  const slash = useSlash(
    msg,
    [
      { id: 'new', label: 'New piece', hint: 'An empty one', run: () => (setMsg(''), onNew()) },
      { id: 'search', label: 'Search', hint: 'Everything, from the top', run: () => (setQ(msg.slice(1).trim()), setMsg(''), setTimeout(() => searchRef.current?.focus(), 50)) },
      { id: 'sample', label: 'Sample piece', hint: 'To try things on', run: () => (setMsg(''), onSample()) },
      { id: 'gestures', label: 'Gestures', run: () => (setMsg(''), void helpDialog.open()) },
      { id: 'backup', label: 'Backup and restore', run: () => (setMsg(''), void backupDialog.open()) },
    ],
    (h) => (setMsg(''), onOpenAt(h)),
  )
  const searchRef = useRef<HTMLInputElement>(null)
  // On a computer, / or ⌘K jumps to the search.
  useEffect(() => {
    if (!active) return
    const k = (e: KeyboardEvent) => {
      const a = document.activeElement
      const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || (a as HTMLElement).isContentEditable)
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [active])
  return (
    <section className={`screen home ${active ? '' : 'away'}`} inert={!active} aria-label="All pieces">
      <SkyLayers />
      <div className="scroll">
        <div className="wrap">
          <header className="hero">
            <p className="kicker">
              {greeting()}
              {sky.label ? ` · ${sky.label}` : ''}
            </p>
            <h1 className="home-title">Timi</h1>
          </header>
          <div className="searchbox">
            <HugeiconsIcon icon={Search01Icon} />
            <input
              ref={searchRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              aria-label="Search everything"
              placeholder="Search everything"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setQ('')
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              }}
            />
            {q && (
              <button type="button" className="clear" aria-label="Clear search" onClick={() => (setQ(''), searchRef.current?.focus())}>
                <HugeiconsIcon icon={Cancel01Icon} />
              </button>
            )}
          </div>
          {q.trim() ? (
            <Results q={q} onOpenAt={onOpenAt} />
          ) : docs.length ? (
            <ul className="rows">
              {docs.map((d) => (
                <Row key={d.id} d={d} onOpen={onOpen} />
              ))}
            </ul>
          ) : (
            <div className="home-empty">
              <b>Nothing here yet</b>
              <span>Write a first thought below. Each thought becomes a fragment you can move, join and split.</span>
            </div>
          )}
          <p className="private">Everything stays on this device.</p>
        </div>
      </div>
      <footer className="composer panel">
        {slash.menu}
        <textarea
          ref={ta}
          className="msg"
          rows={1}
          value={msg}
          aria-label="Start a new piece"
          autoComplete="off"
          placeholder="Start with a thought, or / for more"
          onChange={(e) => setMsg(e.target.value)}
          onKeyDown={(e) => {
            if (slash.onKey(e)) return
            if (e.key === 'Escape' && slash.open) return setMsg('')
            if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer:coarse)').matches && !e.nativeEvent.isComposing) {
              e.preventDefault()
              start()
            }
          }}
        />
        <button type="button" className="cbtn send" aria-label="Start" disabled={!msg.trim() || slash.open} onPointerDown={(e) => e.preventDefault()} onClick={start}>
          <HugeiconsIcon icon={ArrowUp02Icon} />
        </button>
      </footer>
    </section>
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
  const [timing, setTiming] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [msg, setMsg] = useState(() => sessionStorage.getItem('timi.draft') ?? '')
  const [heading, setHeading] = useState(false)
  const [view, setView] = useState<'home' | 'piece'>('home')
  const coarse = matchMedia('(pointer:coarse)').matches

  // While the screens slide, blurs pause: a moving blur is the costliest thing a phone can draw.
  const slide = () => {
    const r = document.documentElement
    r.classList.add('moving')
    clearTimeout((slide as unknown as { t?: number }).t)
    ;(slide as unknown as { t?: number }).t = window.setTimeout(() => r.classList.remove('moving'), 460)
  }
  const open = (id: string) => {
    slide()
    store.setCurrent(id)
    scrollerRef.current!.scrollTop = 0
    setScrolled(false)
    setView('piece')
    history.pushState({ timi: 'piece' }, '')
  }
  const goHome = () => {
    slide()
    editor?.endEdit()
    editor?.release()
    setReading(false)
    setTiming(false)
    setView('home')
    // Let the slide finish before an empty piece disappears from the list.
    setTimeout(() => store.prune(), 500)
  }
  const back = () => (history.state?.timi === 'piece' ? history.back() : goHome())
  const [q, setQ] = useState('')
  /** Open a piece at a found fragment. One from an earlier version can be added back. */
  const openAt = (h: Hit) => {
    open(h.doc.id)
    const b = h.block
    if (!b) return
    if (h.earlier) {
      setTimeout(
        () =>
          toast('This fragment is from an earlier version', {
            description: b.text.length > 80 ? b.text.slice(0, 80) + '…' : b.text,
            action: { label: 'Add it back', onAction: () => insert({ text: b.text, ...(b.h ? { h: true } : {}) }, true) },
          }),
        450,
      )
      return
    }
    setTimeout(() => editor?.show(b.id), 450)
  }
  /** Add a fragment at the end of the open piece. */
  const insert = (b: { text: string; h?: boolean }, reveal = false) => {
    if (!editor) return
    if (editor.E) editor.endEdit()
    store.snap()
    const nb = { id: Math.random().toString(36).slice(2, 10), ...b }
    store.doc().blocks.push(nb)
    editor.quiet = true
    store.save()
    editor.quiet = false
    editor.added(nb.id, false)
    if (reveal) setTimeout(() => editor.show(nb.id), 300)
  }
  const slash = useSlash(
    msg,
    [
      { id: 'heading', label: 'Heading', hint: 'Send the next one as a section heading', run: () => (setMsg(''), setHeading(true)) },
      { id: 'read', label: 'Read', hint: 'And rehearse with a timer', run: () => (setMsg(''), editor?.endEdit(), setReading(true)) },
      { id: 'versions', label: 'Versions', hint: 'Go back in time', run: () => (setMsg(''), editor?.endEdit(), setTiming(true)) },
      { id: 'word', label: 'Word', hint: 'Save as a Word file', run: () => (setMsg(''), void exportWord()) },
      { id: 'copy', label: 'Copy', hint: 'The whole piece as text', run: () => (setMsg(''), void copyText(asText(store.doc()), 'Copied as text')) },
      { id: 'search', label: 'Search', hint: 'Everything, on the welcome screen', run: () => (setQ(msg.slice(1).trim()), setMsg(''), back()) },
      { id: 'new', label: 'New piece', run: () => (setMsg(''), startNew()) },
    ],
    (h) => {
      setMsg('')
      insert({ text: h.block!.text, ...(h.block!.h ? { h: true } : {}) })
      toast(`Added from “${h.doc.title || 'Untitled'}”`, { action: { label: 'Undo', onAction: undo } })
    },
    store.state.cur,
  )
  const startNew = (text?: string) => {
    store.newDoc()
    if (text) {
      store.doc().blocks.push({ id: Math.random().toString(36).slice(2, 10), text })
      store.save()
    }
    open(store.doc().id)
    if (!text && !coarse) setTimeout(() => msgRef.current?.focus(), 450)
  }
  useEffect(() => {
    const pop = () => goHome()
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  })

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
      if (view !== 'piece') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) {
        e.preventDefault()
        undo()
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [editor, view])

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
      <Home active={view === 'home'} onOpen={open} onOpenAt={openAt} onNew={startNew} onSample={() => open(store.addSample())} q={q} setQ={setQ} />
      <section className={`screen piece ${view === 'piece' ? '' : 'away'}`} inert={view !== 'piece'} aria-label={d.title || 'Untitled'}>
      <SkyLayers />
      <main id="scroller" ref={scrollerRef} onScroll={(e) => setScrolled((e.currentTarget as HTMLElement).scrollTop > 70)}>
        <div className="wrap">
          <section className="hero">
            <TitleField editor={editor} />
            <p className="stats">
              {stats.blocks} fragment{stats.blocks === 1 ? '' : 's'} · {stats.words} words · about {stats.time}
              {stats.parked ? ` · ${stats.parked} parked` : ''}
            </p>
          </section>
          <ul id="list" ref={listRef} aria-label="Fragments" />
        </div>
      </main>


      <footer id="composer" ref={composerRef} className="composer panel">
        {slash.menu}
        <button type="button" className="cbtn" aria-label="Send as section heading" aria-pressed={heading} onPointerDown={(e) => e.preventDefault()} onClick={() => setHeading((h) => !h)}>
          <HugeiconsIcon icon={Heading01Icon} />
        </button>
        <textarea
          className="msg"
          ref={msgRef}
          rows={1}
          value={msg}
          aria-label="New fragment"
          autoComplete="off"
          placeholder={heading ? 'Section heading' : 'Add a thought, or / for more'}
          onChange={(e) => setMsg(e.target.value)}
          onFocus={() => editor?.endEdit()}
          onKeyDown={(e) => {
            if (slash.onKey(e)) return
            if (e.key === 'Escape' && slash.open) return setMsg('')
            if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button type="button" className="cbtn send" aria-label="Send" disabled={!msg.trim() || slash.open} onPointerDown={(e) => e.preventDefault()} onClick={send}>
          <HugeiconsIcon icon={ArrowUp02Icon} />
        </button>
      </footer>
      </section>

      {/* One bar for both screens. It never moves: the screens slide underneath it, and its
          buttons cross-fade, so the glass is not redrawn on every frame of the slide. */}
      <div className="edge" aria-hidden="true" />
      <nav className={`topbar ${view}`}>
        <div className="slot left" inert={view !== 'piece'}>
          <GlassButtonGroup size="lg" aria-label="Back">
            <GlassButtonGroupItem aria-label="All pieces" onClick={back}>
              <HugeiconsIcon icon={ArrowLeft01Icon} />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </div>
        <div className={`mini ${scrolled && view === 'piece' ? 'on' : ''}`} aria-hidden={!scrolled || view !== 'piece'}>
          <span className="panel">{d.title || 'Untitled'}</span>
        </div>
        <div className="right">
          <div className="slot for-home" inert={view !== 'home'}>
            <HomeMenu onNew={() => startNew()} onSample={() => open(store.addSample())} />
          </div>
          <div className="slot for-piece" inert={view !== 'piece'}>
            <PieceBar onRead={() => (editor?.endEdit(), setReading(true))} onDeleted={back} onVersions={() => (editor?.endEdit(), setTiming(true))} />
          </div>
        </div>
      </nav>

      {held && editor && <ActionBar key={held.id} id={held.id} rect={held.rect} editor={editor} />}
      {reading && <ReadView onClose={() => setReading(false)} />}
      {timing && <Versions onClose={() => setTiming(false)} />}
      <Dialogs />
      <GlassToaster side="top" align="center" title="Timi" />
    </>
  )
}
