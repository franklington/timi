// The small live demos made of bubbles: in Timi's welcome, and on the landing page.
// They play while a parent with the class "on" holds them (see .on > .demo in styles.css).
import { t } from './i18n'

const Lock = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

export function Write() {
  return (
    <div className="demo write" aria-hidden="true">
      <span className="bub" style={{ '--i': 0 } as React.CSSProperties}>{t('Open with the camping story', 'Mit der Camping-Geschichte anfangen')}</span>
      <span className="bub" style={{ '--i': 1 } as React.CSSProperties}>{t('Thank the parents', 'Den Eltern danken')}</span>
      <span className="bub" style={{ '--i': 2 } as React.CSSProperties}>{t('Keep it short!', 'Kurz halten!')}</span>
      <span className="field">
        <span className="caret" />
        <span className="go" />
      </span>
    </div>
  )
}

export function Shape() {
  return (
    <div className="demo shape" aria-hidden="true">
      <span className="bub a">{t('Thank the parents', 'Den Eltern danken')}</span>
      <span className="bub b">{t('Keep it short!', 'Kurz halten!')}</span>
      <span className="bub c">{t('Open with the camping story', 'Mit der Camping-Geschichte anfangen')}</span>
      <span className="finger" />
    </div>
  )
}

export function Private() {
  return (
    <div className="demo private-demo" aria-hidden="true">
      <span className="dev phone" />
      <span className="dev laptop" />
      <span className="trail" />
      <span className="sealed">
        <Lock />
      </span>
    </div>
  )
}

export function Rehearse() {
  return (
    <div className="demo rehearse" aria-hidden="true">
      <span className="hp">
        {t('Toast', 'Toast')} <small>1 min 20 s</small>
      </span>
      <span className="bub r" style={{ '--i': 0 } as React.CSSProperties}>
        {t('Please raise your glasses', 'Bitte hebt eure Gläser')}
        <b>/</b>
      </span>
      <span className="bub pause r" style={{ '--i': 1 } as React.CSSProperties}>
        {t('Pause · 2 s', 'Pause · 2 s')}
      </span>
      <span className="bub r" style={{ '--i': 2 } as React.CSSProperties}>
        <em>{t('[smile]', '[lächeln]')}</em> {t('To Anna and Tom!', 'Auf Anna und Tom!')}
      </span>
      <span className="bar" />
    </div>
  )
}
