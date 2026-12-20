// The welcome: three pages, each with a small live demo made of bubbles. Shown once, to someone
// opening Timi for the first time; again from ⋯ → Welcome to Timi.

import { useEffect, useRef, useState } from 'react'
import { fresh } from './store'
import { lang, setLang, t } from './i18n'
import { Write, Shape, Rehearse, Private } from './demos'

const SEEN = 'timi.welcomed'

export const intro = { showing: fresh && !localStorage.getItem(SEEN) }
// Someone who already wrote here doesn't need the welcome.
if (!intro.showing) localStorage.setItem(SEEN, '1')

let open: () => void = () => {}
export const showIntro = () => open()

const PAGES = () => [
  {
    demo: <Write />,
    title: t('Write the way you text yourself.', 'Schreib, wie du dir selbst schreibst.'),
    text: t('A thought, a line, half a sentence: send it. Every one becomes a bubble.', 'Ein Gedanke, eine Zeile, ein halber Satz: abschicken. Jeder wird zu einer Blase.'),
  },
  {
    demo: <Shape />,
    title: t('Then shape it.', 'Dann gib ihm Form.'),
    text: t('Hold a bubble and drag it where it belongs; shake it to throw it away. Swipe left to park an idea, right to rewrite it.', 'Halte eine Blase und zieh sie dorthin, wo sie hingehört; schüttel sie, um sie wegzuwerfen. Nach links wischen parkt eine Idee, nach rechts schreibst du sie um.'),
  },
  {
    demo: <Rehearse />,
    title: t('Then rehearse.', 'Dann probe.'),
    text: t('Headings show how long each part runs. A slash adds a pause, [brackets] hold stage directions. Read & rehearse shows it all large.', 'Überschriften zeigen, wie lang jeder Teil dauert. Ein Schrägstrich macht eine Pause, [Klammern] halten Regieanweisungen. Lesen & üben zeigt alles groß.'),
  },
  {
    demo: <Private />,
    title: t('Only yours.', 'Nur deins.'),
    text: t('No account. What you write stays on this device, and syncing between your devices is end-to-end encrypted.', 'Kein Konto. Was du schreibst, bleibt auf diesem Gerät, und der Abgleich zwischen deinen Geräten ist Ende-zu-Ende verschlüsselt.'),
  },
]

export function Intro({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(intro.showing)
  const [leaving, setLeaving] = useState(false)
  const [page, setPage] = useState(0)
  const track = useRef<HTMLDivElement>(null)
  const pages = PAGES()
  const last = page === pages.length - 1

  open = () => {
    intro.showing = true
    setPage(0)
    setLeaving(false)
    setShown(true)
    requestAnimationFrame(() => track.current?.scrollTo({ left: 0 }))
  }

  const go = (i: number) => {
    const el = track.current!
    el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const finish = () => {
    localStorage.setItem(SEEN, '1')
    intro.showing = false
    // Focus now, in the tap itself: only then does a phone bring up its keyboard.
    onDone()
    setLeaving(true)
    setTimeout(() => setShown(false), 520)
  }

  useEffect(() => {
    if (!shown) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') go(Math.min(page + 1, pages.length - 1))
      else if (e.key === 'ArrowLeft') go(Math.max(page - 1, 0))
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })

  if (!shown) return null
  return (
    <div className={`intro ${leaving ? 'leaving' : ''}`} role="dialog" aria-modal="true" aria-label={t('Welcome to Timi', 'Willkommen bei Timi')}>
      <header className="intro-top">
        <button type="button" className="intro-lang" onClick={() => setLang(lang === 'de' ? 'en' : 'de')}>
          {lang === 'de' ? 'English' : 'Deutsch'}
        </button>
        {!last && (
          <button type="button" className="intro-skip" onClick={finish}>
            {t('Skip', 'Überspringen')}
          </button>
        )}
      </header>
      <div
        className="intro-track"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget
          setPage(Math.round(el.scrollLeft / el.clientWidth))
        }}
      >
        {pages.map((p, i) => (
          <section key={i} className={`intro-page ${i === page ? 'on' : ''}`} aria-hidden={i !== page}>
            {p.demo}
            <h2>{p.title}</h2>
            <p>{p.text}</p>
          </section>
        ))}
      </div>
      <footer className="intro-foot">
        <div className="dots" role="tablist" aria-label={t('Pages', 'Seiten')}>
          {pages.map((_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === page} aria-label={`${i + 1}`} className={i === page ? 'on' : ''} onClick={() => go(i)} />
          ))}
        </div>
        <button type="button" className={`intro-go ${last ? 'final' : ''}`} onClick={() => (last ? finish() : go(page + 1))}>
          {last ? t('Start writing', 'Los geht’s') : t('Next', 'Weiter')}
        </button>
      </footer>
    </div>
  )
}
