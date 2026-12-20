// The landing page's glass top bar. Loaded after the page itself, so the text never waits for it.
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group'
import { BarProps, BarFace } from './BarFace'

const GLASS = 'bg-white text-neutral-900 dark:bg-[#2b3040] dark:text-white'

export default function Bar(p: BarProps) {
  return (
    <>
      <GlassButtonGroup size="lg" aria-label="Timi" className={GLASS}>
        <GlassButtonGroupItem asChild>
          <BarFace.Brand onTop={p.onTop} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
      <span className="grow" />
      <GlassButtonGroup size="lg" aria-label={p.openLabel} className={GLASS}>
        <GlassButtonGroupItem className="lang" lang={p.otherLang} onClick={p.onLang}>
          {p.otherLabel}
        </GlassButtonGroupItem>
        <GlassButtonGroupItem asChild>
          <a href={p.app} className="open">
            {p.openLabel}
          </a>
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </>
  )
}
