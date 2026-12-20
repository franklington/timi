import { lazy, Suspense, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { de, setLang } from '../i18n'
import { BarFace, type BarProps } from './BarFace'

// The landing page: the app, small, and one claim next to it; then short films of Timi in use.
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
  faq: 'Privacy & FAQ',
  title: 'Toast for Anna & Tom',
  stats: '1 min 20 s · 168 words',
  h: ['Opening', '24 s'],
  bubbles: ['Good evening, everyone! /', '[raise glass] Ten years ago, Anna sent Tom a text by mistake.', 'He answered anyway.'],
  pause: 'Pause · 2 s',
  parked: 'The camping story?',
  field: 'Next thought…',
  how: 'See how it works.',
  films: [
    ['pause', 'Pauses, where you breathe.', 'A slash in a line is a breath, two are a pause. Or send empty Returns: one second each.'],
    ['merge', 'Move. Join. Split.', 'Hold a bubble to move it. Rest it on another to join them. Return twice to split it again.'],
    ['park', 'Park an idea.', 'Swipe left. It stays with you, outside the speech and its time.'],
    ['directions', 'Notes for the stage.', 'Directions in square brackets never count as words. Find Direction behind the arrow.'],
    ['export', 'Rehearse. Then share.', 'Read it large with a timer, and save it as a Word file.'],
    ['sync', 'Laptop and phone, in step.', 'Show a code on one, scan it with the other. End-to-end encrypted.'],
  ],
  install: ['On your home screen.', 'Timi installs like an app and works offline.'],
  devices: [
    ['iPhone and iPad', 'In Safari: Share, then Add to Home Screen.'],
    ['Android', 'In Chrome: ⋮, then Install app.'],
    ['Mac', 'In Safari: File, then Add to Dock. In Chrome: the install icon in the address bar.'],
    ['Windows', 'In Edge or Chrome: the install icon in the address bar.'],
  ],
}
const DE: typeof EN = {
  claim: ['Schreib deine Rede,', 'Gedanke für Gedanke.'],
  sub: 'Kostenlos. Kein Konto. Deine Worte bleiben auf deinem Gerät.',
  open: 'Timi öffnen',
  other: 'English',
  source: 'Quellcode auf GitHub',
  faq: 'Datenschutz & FAQ',
  title: 'Toast für Anna & Tom',
  stats: '1 min 20 s · 168 Wörter',
  h: ['Anfang', '24 s'],
  bubbles: ['Guten Abend, ihr Lieben! /', '[Glas heben] Vor zehn Jahren schrieb Anna Tom aus Versehen.', 'Er hat trotzdem geantwortet.'],
  pause: 'Pause · 2 s',
  parked: 'Die Camping-Geschichte?',
  field: 'Nächster Gedanke…',
  how: 'So funktioniert’s.',
  films: [
    ['pause', 'Pausen, wo du atmest.', 'Ein Schrägstrich ist ein Atemzug, zwei sind eine Pause. Oder schick leere Zeilen: eine Sekunde pro Zeile.'],
    ['merge', 'Verschieben. Verbinden. Teilen.', 'Halte eine Blase, um sie zu verschieben. Lass sie auf einer anderen ruhen, um beide zu verbinden. Zweimal Return teilt sie wieder.'],
    ['park', 'Eine Idee parken.', 'Nach links wischen. Sie bleibt bei dir, außerhalb der Rede und ihrer Zeit.'],
    ['directions', 'Notizen für die Bühne.', 'Regieanweisungen in eckigen Klammern zählen nie als Wörter. „Regie“ findest du hinter dem Pfeil.'],
    ['export', 'Proben. Dann teilen.', 'Lies alles groß mit einem Timer und sichere es als Word-Datei.'],
    ['sync', 'Laptop und Handy, im Gleichschritt.', 'Zeig auf einem einen Code und scanne ihn mit dem anderen. Ende-zu-Ende-verschlüsselt.'],
  ],
  install: ['Auf deinem Home-Bildschirm.', 'Timi lässt sich wie eine App installieren und funktioniert offline.'],
  devices: [
    ['iPhone und iPad', 'In Safari: Teilen, dann Zum Home-Bildschirm.'],
    ['Android', 'In Chrome: ⋮, dann App installieren.'],
    ['Mac', 'In Safari: Ablage, dann Zum Dock hinzufügen. In Chrome: das Installieren-Symbol in der Adressleiste.'],
    ['Windows', 'In Edge oder Chrome: das Installieren-Symbol in der Adressleiste.'],
  ],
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

/** The films play while they can be seen, and only if motion is welcome. */
function Films() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const vs = [...ref.current!.querySelectorAll('video')]
    if (still) {
      vs.forEach((v) => (v.controls = true))
      return
    }
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const v = e.target as HTMLVideoElement
          if (e.isIntersecting) v.play().catch(() => {})
          else v.pause()
        }
      },
      { threshold: 0.5 },
    )
    vs.forEach((v) => io.observe(v))
    return () => io.disconnect()
  }, [])
  return (
    <section className="how" aria-labelledby="how">
      <h2 id="how">{L.how}</h2>
      <div className="films" ref={ref}>
        {L.films.map(([id, title, text]) => (
          <figure key={id} className={`film ${id}`}>
            <div className="clip">
              <video src={`./videos/${id}.mp4`} poster={`./videos/${id}.jpg`} muted loop playsInline preload="none" aria-label={title} />
            </div>
            <figcaption>
              <b>{title}</b> {text}
            </figcaption>
          </figure>
        ))}
        <figure className="film install">
          <div className="steps">
            {L.devices.map(([d, how]) => (
              <p key={d}>
                <b>{d}</b>
                {how}
              </p>
            ))}
          </div>
          <figcaption>
            <b>{L.install[0]}</b> {L.install[1]}
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

export default function Landing() {
  const bar: BarProps = {
    app: APP,
    openLabel: L.open,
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
      <Films />
      <footer className="foot">
        <button type="button" lang={de ? 'en' : 'de'} onClick={() => setLang(de ? 'en' : 'de')}>
          {L.other}
        </button>
        <span aria-hidden="true">·</span>
        <a href="./faq/">{L.faq}</a>
        <span aria-hidden="true">·</span>
        <a href={SOURCE}>{L.source}</a>
      </footer>
    </div>
  )
}
