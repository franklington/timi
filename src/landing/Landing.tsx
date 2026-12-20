import { lazy, Suspense, type CSSProperties, type ReactNode } from 'react'
import { de, setLang } from '../i18n'
import { BarFace, type BarProps } from './BarFace'

// The landing page: the app, small, and one claim next to it. Nothing else.
// The app in the phone is drawn with Timi's own bubble styles, so it looks exactly like Timi.

const Bar = lazy(() => import('./Bar'))
const APP = './app/'
const SOURCE = 'https://github.com/franklington/timi'

const EN = {
  claim: ['Write your speech', 'one thought at a time.'],
  sub: 'Free. No account. Your words stay on your device.',
  open: 'Open Timi',
  other: 'Deutsch',
  source: 'Source on GitHub',
  title: 'Toast for Anna & Tom',
  stats: '1 min 20 s · 168 words',
  h: ['Opening', '24 s'],
  bubbles: ['Good evening, everyone! /', '[raise glass] Ten years ago, Anna sent Tom a text by mistake.', 'He answered anyway.'],
  pause: 'Pause · 2 s',
  parked: 'The camping story?',
  field: 'Next thought…',
}
const DE: typeof EN = {
  claim: ['Schreib deine Rede,', 'Gedanke für Gedanke.'],
  sub: 'Kostenlos. Kein Konto. Deine Worte bleiben auf deinem Gerät.',
  open: 'Timi öffnen',
  other: 'English',
  source: 'Quellcode auf GitHub',
  title: 'Toast für Anna & Tom',
  stats: '1 min 20 s · 168 Wörter',
  h: ['Anfang', '24 s'],
  bubbles: ['Guten Abend, ihr Lieben! /', '[Glas heben] Vor zehn Jahren schrieb Anna Tom aus Versehen.', 'Er hat trotzdem geantwortet.'],
  pause: 'Pause · 2 s',
  parked: 'Die Camping-Geschichte?',
  field: 'Nächster Gedanke…',
}
const L = de ? DE : EN

/** Directions and pause marks, drawn the way a bubble draws them. */
function Text({ s }: { s: string }) {
  const out: ReactNode[] = []
  let at = 0
  for (const m of s.matchAll(/(\[[^[\]\n]*\])|(?<!\S)(\/{1,3})(?!\S)/g)) {
    if (m.index! > at) out.push(s.slice(at, m.index))
    out.push(
      <span key={m.index} className={m[1] ? 'dir' : 'pm'}>
        {m[0]}
      </span>,
    )
    at = m.index! + m[0].length
  }
  out.push(s.slice(at))
  return <span className="txt">{out}</span>
}

/** Timi, small: a piece with a heading, bubbles, a pause, a parked idea and the field. */
function Phone() {
  const [a, b, c] = L.bubbles
  const i = (n: number) => ({ '--i': n }) as CSSProperties
  return (
    <div className="phone" aria-hidden="true">
      <div className="screen">
        <div className="backdrop" />
        <div className="in">
          <p className="mt">{L.title}</p>
          <p className="ms">{L.stats}</p>
          <ul className="ml">
            <li className="h">
              <div className="b">
                <span className="txt">{L.h[0]}</span>
                <small>{L.h[1]}</small>
              </div>
            </li>
            <li className="gs" style={i(0)}>
              <div className="b">
                <Text s={a} />
              </div>
            </li>
            <li style={i(1)}>
              <div className="b">
                <Text s={b} />
              </div>
            </li>
            <li className="ge" style={i(2)}>
              <div className="b">
                <Text s={c} />
              </div>
            </li>
            <li className="pause gs ge" style={i(3)}>
              <div className="b" data-pause={L.pause} />
            </li>
            <li className="p gs ge" style={i(4)}>
              <div className="b">
                <span className="txt">{L.parked}</span>
              </div>
            </li>
          </ul>
          <div className="mf">
            <span>{L.field}</span>
            <i />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const bar: BarProps = {
    app: APP,
    openLabel: L.open,
    otherLabel: L.other,
    otherLang: de ? 'en' : 'de',
    onLang: () => setLang(de ? 'en' : 'de'),
    onTop: () => scrollTo({ top: 0, behavior: 'smooth' }),
  }
  return (
    <div className="lp">
      <div className="backdrop" />
      <div className="seam" />
      <nav className="topbar">
        <Suspense fallback={<BarFace.Plain {...bar} />}>
          <Bar {...bar} />
        </Suspense>
      </nav>
      <main className="stage">
        <Phone />
        <div className="claim">
          <h1>
            <span>{L.claim[0]}</span>
            <br />
            <em>{L.claim[1]}</em>
          </h1>
          <p>{L.sub}</p>
          <a className="go" href={APP}>
            {L.open}
          </a>
        </div>
      </main>
      <footer className="foot">
        <a href={SOURCE}>{L.source}</a>
      </footer>
    </div>
  )
}
