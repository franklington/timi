import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { de, setLang } from '../i18n'
import { Write, Shape, Rehearse, Private } from '../demos'
import { BarFace, type BarProps } from './BarFace'

const Bar = lazy(() => import('./Bar'))
/** Each section opens with the demo from Timi's welcome. */
const DEMOS = [Write, Shape, Rehearse, Private]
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
    { text: 'Timi looks like a chat with yourself.' },
    { text: 'Send one thought. Then the next.' },
    { text: 'No outline, no blank page. Just the sentence you have right now.' },
    { h: 'Shape' },
    { text: 'Hold a bubble and drag it to where it belongs.' },
    { text: 'Drop it on another one and they *become one thought.*' },
    { text: 'Swipe right to rewrite it.' },
    { text: 'Not sure about this one? Swipe left and park it. It stays, but outside the speech.', p: true },
    { h: 'Rehearse' },
    { text: 'Every heading shows its time, so you know how long each part runs.' },
    { text: 'A slash adds a short pause. / Two slashes, a longer one. //' },
    { text: '[look up] Stage directions go in square brackets. They don’t count as words.' },
    { pause: 2 },
    { text: '**Read & rehearse** shows it all large, ready for the stage.' },
    { h: 'Private' },
    { text: 'Everything stays on your device.' },
    { text: 'On your laptop too? Scan a code. Sync is end-to-end encrypted, and the key never reaches a server.' },
    { text: 'No account. No tracking. Free and open source.' },
  ] as Item[],
  end: 'Your turn. Write a first thought below: it opens in Timi, on your device. Nothing is sent anywhere.',
  field: 'Your first thought…',
  open: 'Open Timi',
  other: 'Deutsch',
  send: 'Start a piece with this',
  fold: 'Fold',
  unfold: 'Unfold',
  pause: 'Pause',
  word: ['word', 'words'],
  parked: 'parked',
  source: 'Source on GitHub',
}

const DE: typeof EN = {
  title: 'Schreib deine Rede, Gedanke für Gedanke.',
  items: [
    { h: 'Schreiben' },
    { text: 'Timi sieht aus wie ein Chat mit dir selbst.' },
    { text: 'Schick einen Gedanken. Dann den nächsten.' },
    { text: 'Keine Gliederung, kein leeres Blatt. Nur der Satz, den du gerade hast.' },
    { h: 'Formen' },
    { text: 'Halte eine Blase und zieh sie dorthin, wo sie hingehört.' },
    { text: 'Leg sie auf eine andere, und beide *werden ein Gedanke.*' },
    { text: 'Wisch nach rechts, um sie umzuschreiben.' },
    { text: 'Noch unsicher? Wisch nach links und park sie. Sie bleibt, aber außerhalb der Rede.', p: true },
    { h: 'Proben' },
    { text: 'Jede Überschrift zeigt ihre Zeit. So weißt du, wie lang jeder Teil dauert.' },
    { text: 'Ein Schrägstrich macht eine kurze Pause. / Zwei eine längere. //' },
    { text: '[aufschauen] Regieanweisungen stehen in eckigen Klammern. Sie zählen nicht als Wörter.' },
    { pause: 2 },
    { text: '**Lesen & üben** zeigt alles groß, bereit für die Bühne.' },
    { h: 'Privat' },
    { text: 'Alles bleibt auf deinem Gerät.' },
    { text: 'Auch am Laptop? Code scannen. Der Abgleich ist Ende-zu-Ende-verschlüsselt, der Schlüssel erreicht nie einen Server.' },
    { text: 'Kein Konto. Kein Tracking. Kostenlos und Open Source.' },
  ],
  end: 'Jetzt du. Schreib unten einen ersten Gedanken: Er öffnet sich in Timi, auf deinem Gerät. Nichts wird verschickt.',
  field: 'Dein erster Gedanke…',
  open: 'Timi öffnen',
  other: 'English',
  send: 'Damit einen Text beginnen',
  fold: 'Einklappen',
  unfold: 'Aufklappen',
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

const Chev = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
)

export default function Landing() {
  const [folded, setFolded] = useState<Set<number>>(new Set())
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
    // A demo plays only while it can be seen.
    const playDemos = () => {
      for (const el of listRef.current!.querySelectorAll<HTMLElement>(':scope > li.show')) {
        const r = el.getBoundingClientRect()
        el.classList.toggle('on', r.bottom > 0 && r.top < innerHeight)
      }
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      playDemos()
      return
    }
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
      playDemos()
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
  let section = -1
  let nth = 0
  const rows: ReactNode[] = []
  L.items.forEach((it, i) => {
    const prev = L.items[i - 1]
    if ('h' in it) nth = sections.findIndex((x) => x.at === i)
    const next = L.items[i + 1]
    if ('h' in it) {
      section = i
      const c = folded.has(i)
      const s = sections.find((x) => x.at === i)!.secs
      rows.push(
        <li key={i} className={`h ${c ? 'c' : ''}`}>
          <div className="b">
            <button
              type="button"
              className="chev"
              aria-expanded={!c}
              aria-label={c ? L.unfold : L.fold}
              onClick={() =>
                setFolded((f) => {
                  const n = new Set(f)
                  if (n.has(i)) n.delete(i)
                  else n.add(i)
                  return n
                })
              }
            >
              <Chev />
            </button>
            <h2 className="txt">{it.h}</h2>
            <small>{dur(s)}</small>
          </div>
        </li>,
      )
      const Demo = DEMOS[nth++]
      if (Demo && !c)
        rows.push(
          <li key={`d${i}`} className="show on">
            <Demo />
          </li>,
        )
      return
    }
    if (folded.has(section)) return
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
