// What the top bar shows, before its glass has loaded and inside it once it has.
import { forwardRef, type AnchorHTMLAttributes } from 'react'

export type BarProps = { app: string; openLabel: string; otherLabel: string; otherLang: string; onLang: () => void; onTop: () => void }

const Brand = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { onTop: () => void }>(function Brand({ onTop, className = '', ...rest }, ref) {
  return (
    <a ref={ref} {...rest} href="#" className={`brand ${className}`} onClick={(e) => (e.preventDefault(), onTop())}>
      <img src="./icon.svg" alt="" width={24} height={24} />
      Timi
    </a>
  )
})

/** The same bar in plain frosted pills: shown at once, swapped for glass when it is ready. */
function Plain(p: BarProps) {
  return (
    <>
      <span className="plain">
        <Brand onTop={p.onTop} />
      </span>
      <span className="grow" />
      <span className="plain">
        <button type="button" className="lang" lang={p.otherLang} onClick={p.onLang}>
          {p.otherLabel}
        </button>
        <a href={p.app} className="open">
          {p.openLabel}
        </a>
      </span>
    </>
  )
}

export const BarFace = { Brand, Plain }
