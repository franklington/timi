import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { de, setLang } from '../i18n'
import { BarFace, type BarProps } from './BarFace'

const Bar = lazy(() => import('./Bar'))
const Send = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

// The landing page is itself a Timi piece: the same sky, the same bubbles, the same glass.
// It is written the way Timi is used, and its headings and stats are counted the way Timi
// counts them. Writing in its field and sending opens Timi with that thought as a new piece.

const APP = './app/'
const SOURCE = 'https://github.com/franklington/timi'

type Item = { h: string } | { text: string; p?: boolean } | { pause: number }

const EN = {
  title: 'Write your speech one thought at a time.',
  items: [
    { h: 'Write' },
    { text: 'Every great speech starts with a single thought.' },
    { text: 'Send it. Then the next one.' },
    { h: 'Shape' },
    { text: 'Move your ideas around until they click.' },
    { text: 'Not ready for this one? Park it for later.', p: true },
    { h: 'Rehearse' },
    { text: 'Know exactly how long every part runs.' },
    { text: 'Breathe where you mean to. /' },
    { text: '[smile] Stage directions, right where you need them.' },
    { h: 'Private' },
    { text: 'Your words stay on your device.' },
    { text: 'Sync is end-to-end encrypted. Not even we can read it.' },
  ] as Item[],
  end: 'Your turn. Start with one thought.',
  field: 'Your first thought…',
  open: 'Open Timi',
  other: 'Deutsch',
  send: 'Start a piece with this',
  pause: 'Pause',
  word: ['word', 'words'],
  parked: 'parked',
  source: 'Source on GitHub',
}

const DE: typeof EN = {
  title: 'Schreib deine Rede, Gedanke für Gedanke.',
  items: [
    { h: 'Schreiben' },
    { text: 'Jede große Rede beginnt mit einem einzigen Gedanken.' },
    { text: 'Schick ihn ab. Dann den nächsten.' },
    { h: 'Formen' },
    { text: 'Schieb deine Ideen herum, bis alles sitzt.' },
    { text: 'Noch nicht so weit? Park sie für später.', p: true },
    { h: 'Proben' },
    { text: 'Wisse genau, wie lang jeder Teil dauert.' },
    { text: 'Atme, wo du es willst. /' },
    { text: '[lächeln] Regieanweisungen, genau dort, wo du sie brauchst.' },
    { h: 'Privat' },
    { text: 'Deine Worte bleiben auf deinem Gerät.' },
    { text: 'Der Abgleich ist Ende-zu-Ende-verschlüsselt. Nicht einmal wir können ihn lesen.' },
  ],
  end: 'Jetzt du. Beginne mit einem Gedanken.',
  field: 'Dein erster Gedanke…',
  open: 'Timi öffnen',
  other: 'English',
  send: 'Damit einen Text beginnen',
  pause: 'Pause',
  word: ['Wort', 'Wörter'],
  parked: 'geparkt',
  source: 'Quellcode auf GitHub',
}

const L = de ? DE : EN

// Counting, as Timi counts: 130 words a minute, directions are not said, marks are pauses.
const MARK_S = [0, 0.5, 2, 3]
const said = (s: string) => s.replace(/\[[^[\]\n]*\]/g, ' ')
const wordsOf = (s: string) => (said(s).match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
const marksOf = (s: string) => (said(s).match(/(?<!\S)\/{1,3}(?!\S)/g) || []).reduce((a, m) => a + MARK_S[m.length], 0)
const secsOf = (it: Item) => ('pause' in it ? it.pause : 'text' in it && !it.p ? (wordsOf(it.text) / 130) * 60 + marksOf(it.text) : 0)
const dur = (s: number) => {
  s = Math.round(s)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`
}

/** The text's own signs, drawn the way a bubble draws them. */
function Text({ s }: { s: string }) {
  const out: ReactNode[] = []
  const re = /(\[[^[\]\n]*\])|(?<!\S)(\/{1,3})(?!\S)|\*\*(.+?)\*\*|\*(.+?)\*/g
  let at = 0
  for (const m of s.matchAll(re)) {
    if (m.index! > at) out.push(s.slice(at, m.index))
    const k = out.length
    if (m[1]) out.push(<span key={k} className="dir">{m[1]}</span>)
    else if (m[2]) out.push(<span key={k} className="pm">{m[2]}</span>)
    else if (m[3]) out.push(<span key={k} className="fb">{m[3]}</span>)
    else out.push(<span key={k} className="fi">{m[4]}</span>)
    at = m.index! + m[0].length
  }
  out.push(s.slice(at))
  return <span className="txt">{out}</span>
}

export default function Landing() {
  const [msg, setMsg] = useState('')
  const listRef = useRef<HTMLUListElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  // Sections: each heading with the bubbles after it.
  const sections: { at: number; secs: number }[] = []
  L.items.forEach((it, i) => {
    if ('h' in it) sections.push({ at: i, secs: 0 })
    else if (sections.length) sections[sections.length - 1].secs += secsOf(it)
  })
  const total = L.items.reduce((a, it) => a + secsOf(it), 0)
  const words = L.items.reduce((a, it) => a + ('text' in it && !it.p ? wordsOf(it.text) : 0), 0)
  const parked = L.items.filter((it) => 'p' in it && it.p).length

  // Bubbles arrive as they scroll into view, the way a sent thought does. Anything above the
  // view's lower edge is shown, so a jump down never leaves bubbles hidden behind it.
  useEffect(() => {
    const scroller = document.getElementById('scroller')!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lis = [...listRef.current!.children] as HTMLElement[]
    lis.forEach((li) => li.classList.add('wait'))
    let frame = 0
    const reveal = () => {
      frame = 0
      let d = 0
      for (const li of listRef.current!.querySelectorAll<HTMLElement>(':scope > li.wait')) {
        if (li.getBoundingClientRect().top > innerHeight * 0.94) break
        li.style.setProperty('--d', `${Math.min(d++, 8) * 70}ms`)
        li.classList.replace('wait', 'new')
      }
    }
    const onScroll = () => (frame ||= requestAnimationFrame(reveal))
    reveal()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  const autosize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight + 2, innerHeight * 0.36)}px`
  }
  // The thought goes to the app in this tab's session storage: it never leaves the device.
  const send = () => {
    const text = msg.trim()
    if (!text) return
    sessionStorage.setItem('timi.new', text)
    location.href = APP
  }

  // Where each bubble sits in its run, for the corners (as in Timi: a run is one block of bubbles).
  const rows: ReactNode[] = []
  L.items.forEach((it, i) => {
    const prev = L.items[i - 1]
    const next = L.items[i + 1]
    if ('h' in it) {
      rows.push(
        <li key={i} className="h">
          <div className="b">
            <h2 className="txt">{it.h}</h2>
            <small>{dur(sections.find((x) => x.at === i)!.secs)}</small>
          </div>
        </li>,
      )
      return
    }
    const gs = !prev || 'h' in prev
    const ge = !next || 'h' in next
    const cls = [gs && 'gs', ge && 'ge', 'p' in it && it.p && 'p', 'pause' in it && 'pause'].filter(Boolean).join(' ')
    rows.push(
      <li key={i} className={cls}>
        {'pause' in it ? (
          <div className="b" data-pause={`${L.pause} · ${it.pause} s`} role="img" aria-label={`${L.pause} · ${it.pause} s`} />
        ) : (
          <div className="b">
            <Text s={it.text} />
          </div>
        )}
      </li>,
    )
  })

  const bar: BarProps = {
    app: APP,
    openLabel: L.open,
    otherLabel: L.other,
    otherLang: de ? 'en' : 'de',
    onLang: () => setLang(de ? 'en' : 'de'),
    onTop: () => document.getElementById('scroller')?.scrollTo({ top: 0, behavior: 'smooth' }),
  }

  return (
    <div className="lp">
      <div className="backdrop" />
      <div className="weather" />
      <div className="seam" />

      <main id="scroller">
        <div className="wrap">
          <header className="hero">
            <h1 id="title">{L.title}</h1>
            <p className="stats">
              {[dur(total), `${words} ${L.word[1]}`, `${parked} ${L.parked}`].join(' · ')}
            </p>
          </header>
          <ul id="list" ref={listRef}>
            {rows}
          </ul>
          <p className="end">{L.end}</p>
          <p className="foot">
            <a href={APP}>{L.open}</a>
            <span aria-hidden="true">·</span>
            <a href={SOURCE}>{L.source}</a>
          </p>
        </div>
      </main>

      <div className="edge" aria-hidden="true" />
      <nav className="topbar">
        <Suspense fallback={<BarFace.Plain {...bar} />}>
          <Bar {...bar} />
        </Suspense>
      </nav>

      <footer className="composer panel">
        <textarea
          ref={fieldRef}
          className="msg"
          rows={1}
          enterKeyHint="send"
          placeholder={L.field}
          aria-label={L.field}
          value={msg}
          onChange={(e) => (setMsg(e.target.value), autosize(e.target))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button type="button" className="cbtn send" aria-label={L.send} title={L.send} disabled={!msg.trim()} onClick={send}>
          <Send />
        </button>
      </footer>
    </div>
  )
}
