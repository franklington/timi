import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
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
import { marks, related, search, terms, type Hit } from './search'
import { asText, docx, fileName, saveFile } from './docx'
import { MOODS, sky, type MoodId } from './sky'
import { de, guessLang, lang, n, setLang, t } from './i18n'

const UNTITLED = t('Untitled', 'Ohne Titel')
/** The glass controls: white glass by day, smoky glass on a dark page. */
const GLASS = 'bg-white text-neutral-900 dark:bg-[#2b3040] dark:text-white'
/** Quoted the way each language quotes. */
const qt = (s: string) => (de ? `„${s}“` : `“${s}”`)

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
    toast.error(t('Copy was blocked', 'Kopieren wurde blockiert'), { description: t('Select the text and copy it by hand.', 'Markiere den Text und kopiere ihn von Hand.') })
  }
}

async function exportWord() {
  const d = store.doc()
  const r = await saveFile(docx(d), fileName(d.title, 'docx'))
  if (r === 'saved') toast.success(t('Word file saved', 'Word-Datei gesichert'), { description: fileName(d.title, 'docx') })
}

function undo() {
  if (!store.undo()) toast(t('Nothing to undo', 'Nichts zu widerrufen'))
}

function WeatherItem() {
  useSyncExternalStore(sky.subscribe, () => `${sky.weatherOn()}${sky.label}`)
  return (
    <GlassMenuCheckboxItem value="weather" checked={sky.weatherOn()} onCheckedChange={(on) => sky.setWeather(Boolean(on))}>
      <span className="flex flex-col leading-tight">
        {t('Sky follows the weather', 'Himmel folgt dem Wetter')}
        <span className="text-[12px] font-normal opacity-60">{sky.weatherOn() ? sky.label || t('Looking outside…', 'Ich schaue nach draußen …') : t('Uses your rough location', 'Nutzt deinen ungefähren Standort')}</span>
      </span>
    </GlassMenuCheckboxItem>
  )
}

function TiltItem() {
  return (
    <GlassMenuCheckboxItem value="tilt" checked={sky.tiltOn()} onCheckedChange={(on) => void sky.setTilt(Boolean(on))}>
      <span className="flex flex-col leading-tight">
        {t('Tilt moves the sky', 'Neigen bewegt den Himmel')}
        <span className="text-[12px] font-normal opacity-60">{t('Uses the motion sensor', 'Nutzt den Bewegungssensor')}</span>
      </span>
    </GlassMenuCheckboxItem>
  )
}

/** The welcome screen's menu: things about Timi as a whole. */
function HomeMenu({ onNew, onSample }: { onNew: () => void; onSample: () => void }) {
  useSyncExternalStore(sky.subscribe, () => `${sky.mood()}${sky.tiltOn()}`)
  return (
    <GlassMenu tempo="quick">
      <GlassButtonGroup size="lg" aria-label="Timi" className={GLASS}>
        <GlassMenuTrigger asChild>
          <GlassButtonGroupItem aria-label={t('More', 'Mehr')}>
            <HugeiconsIcon icon={MoreHorizontalIcon} />
          </GlassButtonGroupItem>
        </GlassMenuTrigger>
        <GlassButtonGroupItem aria-label={t('New piece', 'Neuer Text')} onClick={onNew}>
          <HugeiconsIcon icon={PencilEdit02Icon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <GlassMenuContent align="end" className="max-h-[80dvh] w-72 overflow-y-auto">
        <GlassMenuItem onSelect={onSample}>{t('Sample piece to try things on', 'Beispieltext zum Ausprobieren')}</GlassMenuItem>
        <GlassMenuItem onSelect={() => void helpDialog.open()}>{t('Gestures', 'Gesten')}</GlassMenuItem>
        <GlassMenuItem onSelect={() => void backupDialog.open()}>{t('Backup and restore', 'Sichern und wiederherstellen')}</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuSub>
          <GlassMenuSubTrigger>{t('Background', 'Hintergrund')}</GlassMenuSubTrigger>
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
        <GlassMenuSub>
          <GlassMenuSubTrigger>{t('Language', 'Sprache')}</GlassMenuSubTrigger>
          <GlassMenuSubContent className="w-56">
            <GlassMenuRadioGroup value={lang} onValueChange={(v) => v !== lang && setLang(v as 'de' | 'en')}>
              <GlassMenuRadioItem value="de">Deutsch</GlassMenuRadioItem>
              <GlassMenuRadioItem value="en">English</GlassMenuRadioItem>
            </GlassMenuRadioGroup>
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
      <GlassButtonGroup size="lg" aria-label={t('Piece', 'Text')} className={GLASS}>
        <GlassButtonGroupItem aria-label={t('Undo', 'Widerrufen')} onClick={undo}>
          <HugeiconsIcon icon={Undo02Icon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem aria-label={t('Read and rehearse', 'Lesen und üben')} onClick={onRead}>
          <HugeiconsIcon icon={BookOpen01Icon} />
        </GlassButtonGroupItem>
        <GlassMenuTrigger asChild>
          <GlassButtonGroupItem aria-label={t('More', 'Mehr')}>
            <HugeiconsIcon icon={MoreHorizontalIcon} />
          </GlassButtonGroupItem>
        </GlassMenuTrigger>
      </GlassButtonGroup>
      <GlassMenuContent align="end" className="w-64">
        <GlassMenuItem onSelect={onVersions}>{t('Versions', 'Versionen')}</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem onSelect={() => void exportWord()}>{t('Save as Word', 'Als Word sichern')}</GlassMenuItem>
        <GlassMenuItem onSelect={() => void copyText(asText(store.doc()), t('Copied as text', 'Als Text kopiert'))}>{t('Copy as text', 'Als Text kopieren')}</GlassMenuItem>
        <GlassMenuItem onSelect={() => void helpDialog.open()}>{t('Gestures', 'Gesten')}</GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem
          destructive
          onSelect={async () => {
            if (await confirmDelete()) {
              const name = cur.title || UNTITLED
              store.deleteDoc(cur.id)
              onDeleted()
              toast(t(`Deleted ${qt(name)}`, `${qt(name)} gelöscht`), { action: { label: t('Undo', 'Widerrufen'), onAction: undo } })
            }
          }}
        >
          {t('Delete this piece', 'Diesen Text löschen')}
        </GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}

function Dialogs() {
  const cur = store.doc()
  const backupRef = useRef<HTMLTextAreaElement>(null)
  const restore = () => {
    const k = store.restore(backupRef.current?.value ?? '')
    if (k < 0) toast.error(t('That isn’t a Timi backup', 'Das ist keine Timi-Sicherung'), { description: t('Paste the whole text you copied with Copy Backup.', 'Füge den ganzen Text ein, den du mit „Sicherung kopieren“ kopiert hast.') })
    else toast.success(n(k, 'piece added', 'pieces added', 'Text hinzugefügt', 'Texte hinzugefügt'))
  }
  return (
    <>
      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>{t(`Delete ${qt(cur.title || UNTITLED)}?`, `${qt(cur.title || UNTITLED)} löschen?`)}</GlassDialogTitle>
          <GlassDialogDescription>{t('All its fragments go with it. You can undo it right after.', 'Alle seine Fragmente gehen mit. Du kannst es gleich danach widerrufen.')}</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>{t('Cancel', 'Abbrechen')}</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              {t('Delete', 'Löschen')}
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog controller={backupDialog}>
        <GlassDialogContent>
          <GlassDialogTitle>{t('Backup and Restore', 'Sichern und wiederherstellen')}</GlassDialogTitle>
          <GlassDialogDescription>{t('Everything you write lives only on this device. Copy a backup to keep it safe or to move it to another device, and paste one here to add its pieces.', 'Alles, was du schreibst, liegt nur auf diesem Gerät. Kopiere eine Sicherung, um sie aufzubewahren oder auf ein anderes Gerät zu bringen. Füge hier eine ein, um ihre Texte hinzuzufügen.')}</GlassDialogDescription>
            <textarea
              ref={backupRef}
              rows={3}
              aria-label={t('Backup to restore', 'Sicherung zum Wiederherstellen')}
              placeholder={t('Paste a backup', 'Sicherung hier einfügen')}
              className="mt-3 w-full resize-none rounded-2xl border border-black/10 bg-white/50 p-3 font-mono text-base text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/15 dark:bg-black/20 dark:text-white"
            />
            <GlassDialogFooter>
              <GlassDialogClose>{t('Cancel', 'Abbrechen')}</GlassDialogClose>
              <GlassDialogClose onClick={() => void copyText(store.backup(), t('Backup copied', 'Sicherung kopiert'))}>
                {t('Copy Backup', 'Sicherung kopieren')}
              </GlassDialogClose>
              <GlassDialogClose variant="solid" onClick={restore}>
                {t('Restore', 'Wiederherstellen')}
              </GlassDialogClose>
            </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <GlassDialog controller={helpDialog}>
        <GlassDialogContent>
          <GlassDialogTitle>{t('Gestures', 'Gesten')}</GlassDialogTitle>
          <div className="min-h-0 overflow-y-auto">
            <dl className="mt-2 grid grid-cols-[minmax(6.5rem,auto)_1fr] gap-x-3 gap-y-2 text-left text-[14px] leading-snug">
              {GESTURES.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="m-0 opacity-75">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose variant="solid">{t('Done', 'Fertig')}</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}

const GESTURES: [string, string][] = de
  ? [
      ['Tippen', 'Das Fragment direkt bearbeiten.'],
      ['Return', 'Eine neue Zeile. Zweimal Return teilt das Fragment dort.'],
      ['Löschtaste', 'Ganz am Anfang: mit dem Fragment darüber verbinden.'],
      ['Halten', 'Anheben: darüber erscheinen Aktionen.'],
      ['Halten und ziehen', 'Verschieben. Die anderen machen Platz.'],
      ['Ablegen auf', 'Über der Mitte eines anderen Fragments warten, bis es blau umrandet ist, dann loslassen: die beiden verbinden sich.'],
      ['Nach links wischen', 'Löschen.'],
      ['Nach rechts wischen', 'Eine Idee parken: Sie bleibt, zählt aber nicht zum Text und seiner Dauer.'],
      ['Pfeil am Abschnitt', 'Einen Abschnitt einklappen und ihn dann als Ganzes ziehen.'],
      ['Computer', 'Klicken zum Bearbeiten, mit der Maus ziehen, Rechtsklick für Aktionen, ↑ ↓ am Rand eines Fragments springt zum nächsten, Strg+Z widerruft.'],
    ]
  : [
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
        <GlassButtonGroup aria-label={t('Fragment actions', 'Fragment-Aktionen')} size="lg" className={GLASS}>
          {b.h ? (
            <>
              <GlassButtonGroupItem onClick={() => act('fold')}>{b.c ? t('Unfold', 'Aufklappen') : t('Fold', 'Einklappen')}</GlassButtonGroupItem>
              <GlassButtonGroupItem onClick={() => act('edit')}>{t('Rename', 'Umbenennen')}</GlassButtonGroupItem>
            </>
          ) : (
            <>
              {canSplit && <GlassButtonGroupItem onClick={() => act('split')}>{t('Split', 'Teilen')}</GlassButtonGroupItem>}
              {canJoin && <GlassButtonGroupItem onClick={() => act('join')}>{t('Join', 'Verbinden')}</GlassButtonGroupItem>}
              <GlassButtonGroupItem onClick={() => act('park')}>{b.p ? t('Unpark', 'Zurückholen') : t('Park', 'Parken')}</GlassButtonGroupItem>
            </>
          )}
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem aria-label={b.h && b.c ? t('Delete section', 'Abschnitt löschen') : t('Delete', 'Löschen')} className="text-red-600 dark:text-red-400" onClick={() => act('del')}>
            <HugeiconsIcon icon={Delete02Icon} />
          </GlassButtonGroupItem>
          <GlassDropdownMenuTrigger asChild>
            <GlassButtonGroupItem aria-label={t('More actions', 'Weitere Aktionen')}>
              <HugeiconsIcon icon={MoreHorizontalIcon} />
            </GlassButtonGroupItem>
          </GlassDropdownMenuTrigger>
        </GlassButtonGroup>
        <GlassDropdownMenuContent align="end">
          {!b.h && (
            <GlassDropdownMenuItem onSelect={() => act('edit')}>
              <HugeiconsIcon icon={TextIcon} /> {t('Edit', 'Bearbeiten')}
            </GlassDropdownMenuItem>
          )}
          <GlassDropdownMenuItem onSelect={() => act('below')}>
            <HugeiconsIcon icon={Add01Icon} /> {t('Add below', 'Darunter einfügen')}
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem onSelect={() => act('head')}>
            <HugeiconsIcon icon={b.h ? TextIcon : Heading01Icon} /> {b.h ? t('Make normal text', 'Zu normalem Text') : t('Make heading', 'Zur Überschrift')}
          </GlassDropdownMenuItem>
          <GlassDropdownMenuItem onSelect={() => act('dup')}>
            <HugeiconsIcon icon={Copy01Icon} /> {t('Duplicate', 'Duplizieren')}
          </GlassDropdownMenuItem>
          <GlassDropdownMenuSeparator />
          <GlassDropdownMenuItem onSelect={() => act('copy')}>
            <HugeiconsIcon icon={Copy01Icon} /> {t('Copy text', 'Text kopieren')}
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
    <div className={`readview fixed inset-0 z-30 overflow-y-auto ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label={t(`Read ${d.title || UNTITLED}`, `${d.title || UNTITLED} lesen`)}>
      <div className="readbar">
        <button type="button" className="pill icon" aria-label={t('Close', 'Schließen')} onClick={close}>
          <HugeiconsIcon icon={Cancel01Icon} />
        </button>
        <div className="flex-1" />
        <button type="button" className="pill icon" aria-label={t('Copy as text', 'Als Text kopieren')} onClick={() => void copyText(asText(d), t('Copied as text', 'Als Text kopiert'))}>
          <HugeiconsIcon icon={Copy01Icon} />
        </button>
        <button type="button" className="pill" onClick={() => void exportWord()}>
          <HugeiconsIcon icon={FileExportIcon} /> Word
        </button>
      </div>
      <article className="mx-auto max-w-[680px] px-6 pb-[calc(140px+env(safe-area-inset-bottom))]">
        <h1 className="m-0 font-round text-[34px] leading-[1.1] font-extrabold tracking-tight">{d.title || UNTITLED}</h1>
        <p className="mt-2 mb-8 text-[15px] text-[var(--mute)]">
          {t(`${w} words · aim for about ${dur(w)}`, `${w} Wörter · etwa ${dur(w)}`)}
        </p>
        {!shown.length && <p className="text-[var(--mute)]">{t('Nothing here yet.', 'Noch nichts da.')}</p>}
        {shown.map((b) =>
          b.h ? (
            <h2 key={b.id} className="mt-9 mb-2 font-round text-[15px] font-extrabold text-[#1a6cff]">
              {b.text}
            </h2>
          ) : (
            <p key={b.id} lang={guessLang(b.text)} className="mt-0 mb-4 text-[20px] leading-[1.6] whitespace-pre-wrap hyphens-auto">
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
          <span className="text-[13px] text-[var(--mute)]">{t('of', 'von')} ≈{dur(w)}</span>
          <button type="button" className="pill blue" onClick={() => setRun((r) => !r)}>
            <HugeiconsIcon icon={run ? PauseIcon : PlayIcon} />
            {run ? t('Pause', 'Pause') : ms ? t('Resume', 'Weiter') : t('Rehearse', 'Üben')}
          </button>
          {ms > 0 && !run && (
            <button type="button" className="pill" onClick={() => setMs(0)}>
              {t('Reset', 'Zurücksetzen')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- versions: a time machine for the piece ---------- */
function stamp(at: number) {
  const d = new Date(at)
  const now = new Date()
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  const time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
  if (days === 0) return `${t('Today', 'Heute')}, ${time}`
  if (days === 1) return `${t('Yesterday', 'Gestern')}, ${time}`
  if (days < 7) return `${d.toLocaleDateString(lang, { weekday: 'long' })}, ${time}`
  return `${d.toLocaleDateString(lang, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })}, ${time}`
}

const days = (t: number) => Math.round((new Date(new Date().toDateString()).getTime() - new Date(new Date(t).toDateString()).getTime()) / 864e5)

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
    const at = days(v.t) < 2 ? stamp(v.t).replace(/^./, (c) => c.toLowerCase()) : stamp(v.t)
    toast(t(`Back to the version from ${at}`, `Version von ${at} wiederhergestellt`), { action: { label: t('Undo', 'Widerrufen'), onAction: undo } })
    close()
  }
  return (
    <div className={`tm fixed inset-0 z-30 ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label={t('Versions', 'Versionen')}>
      <div className="readbar">
        <button type="button" className="pill icon" aria-label={t('Close', 'Schließen')} onClick={close}>
          <HugeiconsIcon icon={Cancel01Icon} />
        </button>
        <b className="tm-head">{t('Versions', 'Versionen')}</b>
        <div className="w-10" />
      </div>
      <div className="tm-stage">
        {i > 0 && <div className="tm-ghost g2" aria-hidden="true" />}
        {i > 0 && <div className="tm-ghost g1" aria-hidden="true" />}
        <article key={i} className={`tm-card ${dir}`} aria-live="polite">
          <h2 className="tm-title">{v.title || UNTITLED}</h2>
          {!v.blocks.length && <p className="tm-empty">{t('Empty', 'Leer')}</p>}
          {v.blocks.map((b, k) =>
            b.h ? (
              <h3 key={k} className="tm-h">
                {b.text}
              </h3>
            ) : (
              <p key={k} lang={guessLang(b.text)} className={`tm-f ${b.p ? 'parked' : ''} ${!isNow && !nowTexts.has(b.text) ? 'only' : ''}`}>
                {b.text}
              </p>
            ),
          )}
        </article>
      </div>
      <div className="tm-foot panel">
        <div className="tm-when">
          <b>{isNow ? t('Now', 'Jetzt') : stamp(v.t)}</b>
          <span>
            {n(v.blocks.filter((b) => !b.h).length, 'fragment', 'fragments', 'Fragment', 'Fragmente')} · {n(w, 'word', 'words', 'Wort', 'Wörter')}
            {!isNow && (gone || added) ? ` · ${gone ? t(`${gone} not in your text now`, `${gone} nicht mehr im Text`) : ''}${gone && added ? ', ' : ''}${added ? t(`${added} added since`, `${added} seitdem dazu`) : ''}` : ''}
          </span>
        </div>
        <div className="tm-scrub">
          <button type="button" className="pill icon" aria-label={t('Earlier', 'Früher')} disabled={i === 0} onClick={() => go(i - 1)}>
            <HugeiconsIcon icon={ArrowLeft01Icon} />
          </button>
          <input
            type="range"
            className="tm-range"
            min={0}
            max={stops.length - 1}
            step={1}
            value={i}
            aria-label={t('Point in time', 'Zeitpunkt')}
            aria-valuetext={isNow ? t('Now', 'Jetzt') : stamp(v.t)}
            onChange={(e) => go(Number(e.target.value))}
            style={{ ['--p' as string]: `${stops.length > 1 ? (i / (stops.length - 1)) * 100 : 100}%` }}
          />
          <button type="button" className="pill icon" aria-label={t('Later', 'Später')} disabled={isNow} onClick={() => go(i + 1)}>
            <HugeiconsIcon icon={ArrowRight01Icon} />
          </button>
        </div>
        {stops.length < 2 ? (
          <p className="tm-note">{t('No earlier versions yet. They appear as you write: one for every pause in your edits, kept on this device.', 'Noch keine früheren Versionen. Sie entstehen beim Schreiben: eine bei jeder Pause, gespeichert auf diesem Gerät.')}</p>
        ) : (
          <button type="button" className="pill blue wide" disabled={isNow} onClick={restore}>
            {isNow ? t('This is your piece now', 'So sieht dein Text jetzt aus') : t('Restore this version', 'Diese Version wiederherstellen')}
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
      aria-label={t('Title', 'Titel')}
      aria-placeholder={UNTITLED}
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
  if (!h.block) return t('Title', 'Titel')
  if (h.earlier) return `${t('Earlier version', 'Frühere Version')} · ${when(h.earlier)}`
  if (h.block.h) return t('Section', 'Abschnitt')
  if (h.block.p) return t('Parked', 'Geparkt')
  return ''
}

function Results({ q, onOpenAt }: { q: string; onOpenAt: (h: Hit) => void }) {
  const ts = terms(q)
  const hits = search(q)
  if (!hits.length)
    return (
      <div className="home-empty">
        <b>{t('Nothing found', 'Nichts gefunden')}</b>
        <span>{t(`No piece, fragment or earlier version contains ${qt(q.trim())}.`, `Kein Text, kein Fragment und keine frühere Version enthält ${qt(q.trim())}.`)}</span>
      </div>
    )
  return (
    <ul className="rows results" aria-label={n(hits.length, 'result', 'results', 'Treffer', 'Treffer')}>
      {hits.map((h, k) => (
        <li key={k} className="row" tabIndex={0} role="link" onClick={() => onOpenAt(h)} onKeyDown={(e) => e.key === 'Enter' && onOpenAt(h)}>
          <div className="row-in">
            <div className="row-top">
              <b>{h.block ? h.doc.title || UNTITLED : <Marked text={h.doc.title} ts={ts} />}</b>
              <time>{hitKind(h)}</time>
            </div>
            {h.block && (
              <p lang={guessLang(h.block.text)} className={h.block.p || h.earlier ? 'dim' : ''}>
                <Marked text={h.block.text} ts={ts} />
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

/**
 * Type / at the start of the message box to reuse a fragment from any of your pieces. Before
 * you type a word, it suggests fragments related to the piece you're writing; after the
 * slash, it searches everything. Choose one and a copy joins your piece.
 * ↑ ↓ to move, Return or Tab to choose, Escape to close.
 *
 * A slash anywhere else is just a slash ("Rede/Toast"). To begin with one, type // or a slash
 * and a space; and when nothing matches, sending sends what you typed.
 */
function useFinder(msg: string, docId: string, onPick: (h: Hit) => void) {
  const open = /^\/(?![/\s])/.test(msg) || msg === '/'
  const q = open ? msg.slice(1) : ''
  const ts = terms(q)
  const rel = open && !ts.length ? related(docId) : null
  const items: Hit[] = !open ? [] : rel ? rel.hits : search(q, 40).filter((h) => h.block && !h.block.h && !(h.doc.id === docId && !h.earlier)).slice(0, 12)
  const markWith = rel ? rel.words : ts
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [q])
  const onKey = (e: React.KeyboardEvent) => {
    if (!open || !items.length) return false
    if (e.key === 'ArrowDown') setActive((a) => Math.min(items.length - 1, a + 1))
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.nativeEvent.isComposing) onPick(items[active])
    else return false
    e.preventDefault()
    return true
  }
  const label = rel ? (rel.recent ? t('Recent, from your other pieces', 'Zuletzt, aus deinen anderen Texten') : t('Related to this piece', 'Passt zu diesem Text')) : t('From your pieces', 'Aus deinen Texten')
  const tip = !items.length
    ? t('Send writes it as it is. To begin with a slash, type //.', 'Senden schreibt es so, wie es dasteht. Für einen Schrägstrich am Anfang tippe //.')
    : ts.length
      ? t('Choose one to add a copy. To write a slash, type //.', 'Wähle eins, um eine Kopie einzufügen. Für einen Schrägstrich tippe //.')
      : t('Keep typing to search all your pieces, or type // to write a slash.', 'Tippe weiter, um alle Texte zu durchsuchen, oder // für einen Schrägstrich.')
  const menu = open ? (
    <div className="slash" role="listbox" aria-label={t('Reuse a fragment', 'Fragment wiederverwenden')} onPointerDown={(e) => e.preventDefault()}>
      {items.length > 0 && <div className="slash-label">{label}</div>}
      {items.map((h, k) => (
        <div key={k} role="option" aria-selected={k === active} className={`slash-item frag ${k === active ? 'on' : ''}`} onClick={() => onPick(h)} onPointerEnter={() => setActive(k)}>
          <span className="slash-from">
            {h.doc.title || UNTITLED}
            {hitKind(h) ? ` · ${hitKind(h)}` : ''}
          </span>
          <span className="slash-text" lang={guessLang(h.block!.text)}>
            <Marked text={h.block!.text} ts={markWith} window={110} />
          </span>
        </div>
      ))}
      {!items.length && <div className="slash-none">{ts.length ? t(`No fragment contains ${qt(q.trim())}.`, `Kein Fragment enthält ${qt(q.trim())}.`) : t('Nothing to reuse yet: your other pieces are empty.', 'Noch nichts zum Wiederverwenden: Deine anderen Texte sind leer.')}</div>}
      <div className="slash-tip">{tip}</div>
    </div>
  ) : null
  /** What sending writes: // at the start stands for one slash. */
  const literal = (text: string) => text.replace(/^\/\//, '/')
  return { open, picking: open && items.length > 0, menu, onKey, literal }
}

/* ---------- the welcome screen: every piece, newest first ---------- */
const T = t
function when(t: number) {
  const d = new Date(t)
  const now = new Date()
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  if (Date.now() - t < 6e4) return T('Now', 'Jetzt')
  if (days === 0) return d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
  if (days === 1) return T('Yesterday', 'Gestern')
  if (days < 7) return d.toLocaleDateString(lang, { weekday: 'long' })
  return d.toLocaleDateString(lang, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
}

function greeting() {
  const now = new Date()
  const h = now.getHours()
  const k = h < 5 ? 0 : h < 12 ? 1 : h < 17 ? 2 : h < 22 ? 3 : 0
  // German makes one word of it: Sonntagmorgen.
  if (de) return `${now.toLocaleDateString('de', { weekday: 'long' })}${['nacht', 'morgen', 'nachmittag', 'abend'][k]}`
  return `${now.toLocaleDateString('en', { weekday: 'long' })} ${['night', 'morning', 'afternoon', 'evening'][k]}`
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
            toast(t(`Deleted ${qt(d.title || UNTITLED)}`, `${qt(d.title || UNTITLED)} gelöscht`), { action: { label: t('Undo', 'Widerrufen'), onAction: undo } })
          }, 240)
        } else set(0, true)
      }}
      onPointerCancel={() => ((g.current = null), set(0, true))}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(d.id))}
      tabIndex={0}
      role="link"
      aria-label={`${d.title || UNTITLED}, ${n(st.blocks, 'fragment', 'fragments', 'Fragment', 'Fragmente')}, ${when(d.updated)}`}
    >
      <div className="row-in">
        <div className="row-top">
          <b>{d.title || UNTITLED}</b>
          <time>{when(d.updated)}</time>
        </div>
        <p lang={first ? guessLang(first.text) : undefined}>{first ? first.text : t('Empty', 'Leer')}</p>
        <small>
          {n(st.blocks, 'fragment', 'fragments', 'Fragment', 'Fragmente')} · {t('about', 'etwa')} {st.time}
        </small>
      </div>
      <span className="row-del" aria-hidden="true">
        <HugeiconsIcon icon={Delete02Icon} />
      </span>
    </li>
  )
}

/* ---------- starting something new ---------- */
type Starter = { title: string; hint: string }
const STARTERS: Starter[] = de
  ? [
      { title: 'Rede', hint: 'Womit fängst du an?' },
      { title: 'Trinkspruch', hint: 'Auf wen hebst du das Glas?' },
      { title: 'Präsentation', hint: 'Was sollen alle danach wissen?' },
      { title: 'Brief', hint: 'An wen schreibst du?' },
      { title: 'Gedanken', hint: 'Was geht dir durch den Kopf?' },
    ]
  : [
      { title: 'Speech', hint: 'How do you want to begin?' },
      { title: 'Toast', hint: 'Who are you raising a glass to?' },
      { title: 'Presentation', hint: 'What should everyone know afterwards?' },
      { title: 'Letter', hint: 'Who are you writing to?' },
      { title: 'Notes to self', hint: 'What’s going through your head?' },
    ]
const PROMPTS = de
  ? ['Was möchtest du sagen?', 'Was liegt dir auf der Zunge?', 'Worüber willst du heute sprechen?', 'Ein Gedanke reicht für den Anfang.', 'Wem willst du etwas sagen?']
  : ['What do you want to say?', 'What’s on the tip of your tongue?', 'What do you want to talk about today?', 'One thought is enough to begin.', 'Who do you want to say something to?']

/** The invitation at the top of the welcome screen: a question, and a few ways in. */
function StartCard({ onNew, onSample, first }: { onNew: (text?: string, kind?: Starter) => void; onSample: () => void; first: boolean }) {
  // A new question every few hours, the same one while you look.
  const prompt = PROMPTS[Math.floor(Date.now() / 108e5) % PROMPTS.length]
  return (
    <section className={`start ${first ? 'first' : ''}`} aria-label={t('Start something new', 'Etwas Neues beginnen')}>
      <h2>{prompt}</h2>
      <p>
        {first
          ? t('Write one thought at a time, as if texting yourself. Every thought becomes a fragment you can move, join and split later.', 'Schreib Gedanke für Gedanke, als würdest du dir selbst schreiben. Jeder Gedanke wird ein Fragment, das du später verschieben, verbinden und teilen kannst.')
          : t('Begin with a thought. Order comes later.', 'Fang mit einem Gedanken an. Ordnung kommt später.')}
      </p>
      <div className="chips">
        <button type="button" className="chip blank" onClick={() => onNew()}>
          <HugeiconsIcon icon={PencilEdit02Icon} />
          {t('Blank', 'Leer')}
        </button>
        {STARTERS.map((s) => (
          <button key={s.title} type="button" className="chip" onClick={() => onNew(undefined, s)}>
            {s.title}
          </button>
        ))}
      </div>
      {first && (
        <button type="button" className="start-sample" onClick={onSample}>
          {t('Or look around in a sample piece first', 'Oder schau dich erst in einem Beispieltext um')}
        </button>
      )}
    </section>
  )
}

function Home({ onOpen, onOpenAt, onNew, onSample, active, q, setQ }: { onOpen: (id: string) => void; onOpenAt: (h: Hit) => void; onNew: (text?: string, kind?: Starter) => void; onSample: () => void; active: boolean; q: string; setQ: (q: string) => void }) {
  useStore()
  useSyncExternalStore(sky.subscribe, () => sky.label)
  const docs = store.state.docs.filter((d) => d.blocks.length || d.title.trim()).sort((a, b) => b.updated - a.updated)
  const [msg, setMsg] = useState('')
  const ta = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const t = ta.current!
    // Empty, it stays one line: Safari would otherwise grow it to fit a long placeholder.
    t.style.height = 'auto'
    if (msg) t.style.height = `${Math.min(t.scrollHeight + 2, innerHeight * 0.3)}px`
  }, [msg])
  const start = () => {
    const t = msg.trim()
    if (!t) return
    setMsg('')
    ta.current?.blur()
    onNew(t)
  }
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
    <section className={`screen home ${active ? '' : 'away'}`} inert={!active} aria-label={t('All pieces', 'Alle Texte')}>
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
          {(docs.length > 0 || q) && (
            <div className="searchbox">
              <HugeiconsIcon icon={Search01Icon} />
              <input
                ref={searchRef}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
                aria-label={t('Search everything', 'Alles durchsuchen')}
                placeholder={t('Search everything', 'Alles durchsuchen')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setQ('')
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                }}
              />
              {q && (
                <button type="button" className="clear" aria-label={t('Clear search', 'Suche leeren')} onClick={() => (setQ(''), searchRef.current?.focus())}>
                  <HugeiconsIcon icon={Cancel01Icon} />
                </button>
              )}
            </div>
          )}
          {!q.trim() && <StartCard onNew={onNew} onSample={onSample} first={!docs.length} />}
          {q.trim() ? (
            <Results q={q} onOpenAt={onOpenAt} />
          ) : (
            docs.length > 0 && (
              <>
                <h2 className="rows-head">{t('Your pieces', 'Deine Texte')}</h2>
                <ul className="rows">
                  {docs.map((d) => (
                    <Row key={d.id} d={d} onOpen={onOpen} />
                  ))}
                </ul>
              </>
            )
          )}
          <p className="private">{t('Everything stays on this device.', 'Alles bleibt auf diesem Gerät.')}</p>
        </div>
      </div>
      <footer className="composer panel">
        <textarea
          ref={ta}
          className="msg"
          rows={1}
          value={msg}
          aria-label={t('Start a new piece', 'Neuen Text beginnen')}
          autoComplete="off"
          placeholder={t('Or just start writing', 'Oder einfach losschreiben')}
          lang={guessLang(msg)}
          onChange={(e) => setMsg(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer:coarse)').matches && !e.nativeEvent.isComposing) {
              e.preventDefault()
              start()
            }
          }}
        />
        <button type="button" className="cbtn send" aria-label={t('Start', 'Los')} disabled={!msg.trim()} onPointerDown={(e) => e.preventDefault()} onClick={start}>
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
  const [still, setStill] = useState(false)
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
    setStarter(null)
    msgRef.current?.blur()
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
          toast(t('This fragment is from an earlier version', 'Dieses Fragment stammt aus einer früheren Version'), {
            description: b.text.length > 80 ? b.text.slice(0, 80) + '…' : b.text,
            action: { label: t('Add it back', 'Wieder einfügen'), onAction: () => insert({ text: b.text, ...(b.h ? { h: true } : {}) }, true) },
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
  const slash = useFinder(msg, store.state.cur, (h) => {
    setMsg('')
    insert({ text: h.block!.text })
    toast(t(`Added from ${qt(h.doc.title || UNTITLED)}`, `Aus ${qt(h.doc.title || UNTITLED)} übernommen`), { action: { label: t('Undo', 'Widerrufen'), onAction: undo } })
  })
  const [starter, setStarter] = useState<string | null>(null)
  const pieceRef = useRef<HTMLElement>(null)
  /** A new piece: from a first thought, from one of the quick starts, or blank. */
  const startNew = (text?: string, kind?: Starter) => {
    store.newDoc()
    if (kind) store.doc().title = kind.title
    if (text) store.doc().blocks.push({ id: Math.random().toString(36).slice(2, 10), text })
    if (text || kind) store.save()
    setStarter(kind?.hint ?? null)
    open(store.doc().id)
    if (!text) {
      // Focus now, while the tap is still going on: only then does a phone bring up its keyboard.
      const el = pieceRef.current
      if (el) {
        el.inert = false
        el.classList.remove('away')
      }
      msgRef.current?.focus({ preventScroll: true })
    }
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
      toast: (m, u, still) => {
        // A toast reads the toaster's setting as it arrives: switch the lean off just for this one.
        if (still) flushSync(() => setStill(true))
        if (u) toast(m, { action: { label: t('Undo', 'Widerrufen'), onAction: undo } })
        else toast(m)
        if (still) setTimeout(() => setStill(false), 150)
      },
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
    if (msg) t.style.height = `${Math.min(t.scrollHeight + 2, innerHeight * 0.36)}px`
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
    const t = slash.literal(msg.trim())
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
    setStarter(null)
  }

  return (
    <>
      <Home active={view === 'home'} onOpen={open} onOpenAt={openAt} onNew={startNew} onSample={() => open(store.addSample())} q={q} setQ={setQ} />
      <section ref={pieceRef} className={`screen piece ${view === 'piece' ? '' : 'away'}`} inert={view !== 'piece'} aria-label={d.title || UNTITLED}>
      <SkyLayers />
      <main id="scroller" ref={scrollerRef} onScroll={(e) => setScrolled((e.currentTarget as HTMLElement).scrollTop > 70)}>
        <div className="wrap">
          <section className="hero">
            <TitleField editor={editor} />
            <p className="stats">
              {n(stats.blocks, 'fragment', 'fragments', 'Fragment', 'Fragmente')} · {n(stats.words, 'word', 'words', 'Wort', 'Wörter')} · {t('about', 'etwa')} {stats.time}
              {stats.parked ? ` · ${t(`${stats.parked} parked`, `${stats.parked} geparkt`)}` : ''}
            </p>
          </section>
          <ul id="list" ref={listRef} aria-label={t('Fragments', 'Fragmente')} />
        </div>
      </main>


      <footer id="composer" ref={composerRef} className="composer panel">
        {slash.menu}
        <button type="button" className="cbtn" aria-label={t('Send as section heading', 'Als Abschnittsüberschrift senden')} aria-pressed={heading} onPointerDown={(e) => e.preventDefault()} onClick={() => setHeading((h) => !h)}>
          <HugeiconsIcon icon={Heading01Icon} />
        </button>
        <textarea
          className="msg"
          ref={msgRef}
          rows={1}
          value={msg}
          aria-label={t('New fragment', 'Neues Fragment')}
          autoComplete="off"
          placeholder={heading ? t('Section heading', 'Abschnittsüberschrift') : (starter ?? t('A thought, or / to reuse', 'Gedanke, oder / zum Wiederholen'))}
          lang={guessLang(msg)}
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
        <button type="button" className="cbtn send" aria-label={t('Send', 'Senden')} disabled={!msg.trim() || slash.picking} onPointerDown={(e) => e.preventDefault()} onClick={send}>
          <HugeiconsIcon icon={ArrowUp02Icon} />
        </button>
      </footer>
      </section>

      {/* One bar for both screens. It never moves: the screens slide underneath it, and its
          buttons cross-fade, so the glass is not redrawn on every frame of the slide. */}
      <div className="edge" aria-hidden="true" />
      <nav className={`topbar ${view}`}>
        <div className="slot left" inert={view !== 'piece'}>
          <GlassButtonGroup size="lg" aria-label={t('Back', 'Zurück')} className={GLASS}>
            <GlassButtonGroupItem aria-label={t('All pieces', 'Alle Texte')} onClick={back}>
              <HugeiconsIcon icon={ArrowLeft01Icon} />
            </GlassButtonGroupItem>
          </GlassButtonGroup>
        </div>
        <div className={`mini ${scrolled && view === 'piece' ? 'on' : ''}`} aria-hidden={!scrolled || view !== 'piece'}>
          <span className="panel">{d.title || UNTITLED}</span>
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
      <GlassToaster side="top" align="center" title="Timi" gather={!still} />
    </>
  )
}
