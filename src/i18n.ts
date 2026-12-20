// Timi speaks German and English. The language follows the device until you choose one in
// the menu. Texts are written in place, English first: t('Gestures', 'Gesten').

export type Lang = 'de' | 'en'
const KEY = 'timi.lang'

function pick(): Lang {
  const saved = localStorage.getItem(KEY)
  if (saved === 'de' || saved === 'en') return saved
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const l of prefs) {
    if (/^de\b/i.test(l)) return 'de'
    if (/^en\b/i.test(l)) return 'en'
  }
  return 'en'
}

export const lang: Lang = pick()
document.documentElement.lang = lang
// The label CSS writes after a parked fragment.
document.documentElement.style.setProperty('--parked-label', lang === 'de' ? "' · geparkt'" : "' · parked'")
export const de = lang === 'de'
export const followsDevice = () => !localStorage.getItem(KEY)

export const t = (en: string, deText: string) => (de ? deText : en)
/** One or many: n(3, 'fragment', 'fragments', 'Fragment', 'Fragmente') → "3 fragments". */
export const n = (k: number, en1: string, enN: string, de1: string, deN: string) => `${k} ${de ? (k === 1 ? de1 : deN) : k === 1 ? en1 : enN}`

/** Switches the language. The page reloads, so every text changes at once. */
export function setLang(l: Lang | 'auto') {
  if (l === 'auto') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, l)
  location.reload()
}

// Words that give a text away as German or English.
const DE = new Set('der die das und ist nicht ich du wir ihr sie ein eine einen mit auf für von zu den dem sich auch noch aber wenn dann als bei nach wie was mein meine dass im ist sind war hat haben wird kann mich dich uns euch oder schon sehr nur gibt heute'.split(' '))
const EN = new Set('the and is not i you we they a an with on for of to it this that but if then as at how what my be are was has have will can me us or just very only there today'.split(' '))

/**
 * German or English, for one fragment, so spellcheck and hyphenation fit what you wrote.
 * Undefined when it can't tell.
 */
export function guessLang(text: string): Lang | undefined {
  const ws = text.toLowerCase().match(/[\p{L}']+/gu)
  if (!ws) return
  let d = /[äöüß]/i.test(text) ? 2 : 0
  let e = 0
  for (const w of ws) {
    if (DE.has(w)) d++
    if (EN.has(w)) e++
  }
  if (d > e) return 'de'
  if (e > d) return 'en'
}
