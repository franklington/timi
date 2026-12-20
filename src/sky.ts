// The sky behind the bubbles. It follows the time of day, turns a little differently each day,
// and, only if you switch it on, takes on the weather where you are.
//
// Privacy: the weather is off until you choose it. Then your position is rounded to about 10 km
// before it is sent to Open-Meteo (no account, no key, no cookies), at most every 30 minutes.
// Nothing you write is ever sent.
import { t } from './i18n'

type RGB = [number, number, number]
type Mood = { at: number; c: [string, string, string]; bg: string }

// Colour fields for points in the day (hours, 0–24). Between two points they blend.
const DAY: Mood[] = [
  { at: 0, c: ['#8f9cf0', '#b7a4f5', '#7fcbe0'], bg: '#e8eaf5' }, // night
  { at: 5, c: ['#a9a8f2', '#f3b6c6', '#a8d8ec'], bg: '#eeecf4' }, // before dawn
  { at: 7, c: ['#ffc6a5', '#c9b8ff', '#ffe3a0'], bg: '#f6f0ec' }, // dawn
  { at: 10, c: ['#9fd4ff', '#aef0da', '#fff0b8'], bg: '#eef3f8' }, // morning
  { at: 13, c: ['#86c8ff', '#ffc29e', '#9ef2dc'], bg: '#eef2f9' }, // midday
  { at: 17, c: ['#a6c4ff', '#ffcf9a', '#ffb7c5'], bg: '#f2f0f4' }, // afternoon
  { at: 19.5, c: ['#ffa98c', '#c79bff', '#ff9fbc'], bg: '#f5ebea' }, // dusk
  { at: 22, c: ['#8f9cf0', '#b7a4f5', '#7fcbe0'], bg: '#e8eaf5' }, // night
  { at: 24, c: ['#8f9cf0', '#b7a4f5', '#7fcbe0'], bg: '#e8eaf5' },
]

/** Fixed looks you can choose instead of following the day. `at` is the hour it borrows. */
export const MOODS = [
  { id: 'auto', name: t('Follows the day', 'Folgt dem Tag'), at: -1 },
  { id: 'dawn', name: t('Dawn', 'Morgengrauen'), at: 7 },
  { id: 'morning', name: t('Morning', 'Morgen'), at: 10 },
  { id: 'midday', name: t('Midday', 'Mittag'), at: 13 },
  { id: 'afternoon', name: t('Afternoon', 'Nachmittag'), at: 17 },
  { id: 'dusk', name: t('Dusk', 'Abenddämmerung'), at: 19.5 },
  { id: 'night', name: t('Night', 'Nacht'), at: 23 },
  { id: 'plain', name: t('Plain', 'Schlicht'), at: -2 },
] as const
export type MoodId = (typeof MOODS)[number]['id']
const PLAIN: Mood = { at: 0, c: ['#dfe4ec', '#e9e5ee', '#e1e9e7'], bg: '#eef0f4' }

export type Weather = 'clear' | 'clouds' | 'fog' | 'rain' | 'snow' | 'storm'
// How each kind of weather tints the sky: towards a colour, by an amount.
const TINT: Record<Weather, [string, number]> = {
  clear: ['#ffffff', 0],
  clouds: ['#c3c8d2', 0.38],
  fog: ['#d9dbe0', 0.55],
  rain: ['#8d9bb5', 0.42],
  snow: ['#f4f7ff', 0.5],
  storm: ['#5d6680', 0.5],
}

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
const css = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB

// A small, repeatable random generator: the same day gives the same sky.
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

// Turn a colour's hue by some degrees, keeping it soft.
function turn(c: RGB, deg: number): RGB {
  const [r, g, b] = c.map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return c
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (h * 60 + deg + 360) % 360
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

const MKEY = 'timi.sky'
const TKEY = 'timi.tilt'
const WKEY = 'timi.weather'
const WCACHE = 'timi.weather.last'

export const sky = {
  weatherOn: () => localStorage.getItem(WKEY) === '1',
  mood: () => (localStorage.getItem(MKEY) as MoodId | null) ?? 'auto',
  setMood(id: MoodId) {
    if (id === 'auto') localStorage.removeItem(MKEY)
    else localStorage.setItem(MKEY, id)
    this.update()
  },
  weather: null as Weather | null,
  label: '',
  listeners: new Set<() => void>(),

  paint() {
    const now = new Date()
    const mood = MOODS.find((m) => m.id === this.mood()) ?? MOODS[0]
    const h = mood.at >= 0 ? mood.at : now.getHours() + now.getMinutes() / 60
    const i = DAY.findIndex((m) => m.at > h) - 1
    const plain = mood.id === 'plain'
    const a = plain ? PLAIN : DAY[i]
    const b = plain ? PLAIN : DAY[i + 1]
    const t = plain ? 0 : (h - a.at) / (b.at - a.at)
    const ease = t * t * (3 - 2 * t)

    const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 6e4) / 864e5)
    const rnd = seeded(day * 7919)
    const shift = plain ? 0 : (rnd() - 0.5) * 36 // the day's own small turn of hue, ±18°

    const [tc, ta] = TINT[this.weather ?? 'clear']
    const root = document.documentElement.style
    for (let k = 0; k < 3; k++) {
      let c = mix(hex(a.c[k]), hex(b.c[k]), ease)
      c = turn(c, shift)
      c = mix(c, hex(tc), ta)
      root.setProperty(`--s${k + 1}`, css(c))
    }
    const sbg = mix(mix(hex(a.bg), hex(b.bg), ease), hex(tc), ta * 0.35)
    root.setProperty('--sbg', css(sbg))
    // The dark page's colour as a plain hex, so Safari can tint its bars with it.
    const dbg = css(mix(hex('#05070c'), sbg, 0.04))
    root.setProperty('--dbg', dbg)
    // Where the colour fields sit today, and how far they wander.
    const pos = [
      [rnd() * 30 - 5, rnd() * 25 - 10],
      [80 + rnd() * 30, 30 + rnd() * 40],
      [rnd() * 60 + 10, 95 + rnd() * 20],
    ]
    pos.forEach(([x, y], k) => {
      root.setProperty(`--x${k + 1}`, `${x.toFixed(1)}%`)
      root.setProperty(`--y${k + 1}`, `${y.toFixed(1)}%`)
    })
    document.documentElement.dataset.weather = this.weather ?? 'clear'
    document.querySelector('meta[name="theme-color"][media*="light"]')?.setAttribute('content', css(sbg))
    document.querySelector('meta[name="theme-color"][media*="dark"]')?.setAttribute('content', dbg)
  },

  async fetchWeather(ask: boolean) {
    if (!this.weatherOn()) return
    const cached = JSON.parse(localStorage.getItem(WCACHE) || 'null') as { w: Weather; label: string; code?: number; t: number } | null
    if (cached && Date.now() - cached.t < 30 * 6e4) {
      this.weather = cached.w
      this.label = cached.code !== undefined ? kind(cached.code)[1] : cached.label
      return this.update()
    }
    if (!('geolocation' in navigator)) return
    // Only ask for the position when the person has just turned this on; later, use it only if already allowed.
    if (!ask && navigator.permissions) {
      const p = await navigator.permissions.query({ name: 'geolocation' as PermissionName }).catch(() => null)
      if (p && p.state !== 'granted') return
    }
    const pos = await new Promise<GeolocationPosition | null>((ok) =>
      navigator.geolocation.getCurrentPosition(ok, () => ok(null), { maximumAge: 3 * 3600e3, timeout: 15e3, enableHighAccuracy: false }),
    )
    if (!pos) {
      if (ask) {
        this.setWeather(false)
        this.emit(t('Location wasn’t allowed, so the sky follows the time of day only.', 'Der Standort wurde nicht erlaubt, also folgt der Himmel nur der Tageszeit.'))
      }
      return
    }
    const lat = pos.coords.latitude.toFixed(1)
    const lon = pos.coords.longitude.toFixed(1)
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`, { referrerPolicy: 'no-referrer', credentials: 'omit' })
      const j = await r.json()
      const code = Number(j?.current?.weather_code)
      const [w, label] = kind(code)
      this.weather = w
      this.label = label
      localStorage.setItem(WCACHE, JSON.stringify({ w, label, code, t: Date.now() }))
      this.update()
    } catch {
      /* offline: keep the sky as it is */
    }
  },

  setWeather(on: boolean) {
    if (on) localStorage.setItem(WKEY, '1')
    else {
      localStorage.removeItem(WKEY)
      localStorage.removeItem(WCACHE)
      this.weather = null
      this.label = ''
    }
    this.update()
    if (on) void this.fetchWeather(true)
  },

  message: '',
  emit(msg: string) {
    this.message = msg
    this.listeners.forEach((f) => f())
    this.message = ''
  },
  update() {
    this.paint()
    this.listeners.forEach((f) => f())
  },
  subscribe(f: () => void) {
    sky.listeners.add(f)
    return () => {
      sky.listeners.delete(f)
    }
  },

  /* ---------- tilt: the sky shifts a little as you tilt the phone ---------- */
  tiltOn: () => localStorage.getItem(TKEY) !== '0' && (localStorage.getItem(TKEY) === '1' || !tiltNeedsAsking()),
  tiltAvailable: () => typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  async setTilt(on: boolean) {
    if (on && tiltNeedsAsking()) {
      // iPhone and iPad: a one-time Allow, which Safari only shows from a tap.
      const r = await (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission().catch(() => 'denied')
      if (r !== 'granted') {
        this.emit(t('Motion wasn’t allowed. You can allow it later in Safari’s website settings.', 'Bewegung wurde nicht erlaubt. Du kannst es später in den Website-Einstellungen von Safari erlauben.'))
        return
      }
    }
    localStorage.setItem(TKEY, on ? '1' : '0')
    tilt(on && this.tiltAvailable())
    this.update()
  },

  start() {
    tilt(this.tiltOn() && this.tiltAvailable())
    this.paint()
    void this.fetchWeather(false)
    setInterval(() => {
      this.paint()
      void this.fetchWeather(false)
    }, 5 * 6e4)
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && (this.paint(), void this.fetchWeather(false)))
  },
}

// WMO weather codes, as Open-Meteo reports them.
function kind(code: number): [Weather, string] {
  if (code <= 1) return ['clear', code === 0 ? t('Clear', 'Klar') : t('Mostly clear', 'Überwiegend klar')]
  if (code <= 3) return ['clouds', code === 2 ? t('Partly cloudy', 'Teils bewölkt') : t('Cloudy', 'Bewölkt')]
  if (code === 45 || code === 48) return ['fog', t('Fog', 'Nebel')]
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', t('Snow', 'Schnee')]
  if (code >= 95) return ['storm', t('Thunderstorm', 'Gewitter')]
  if (code >= 51) return ['rain', code < 60 ? t('Drizzle', 'Nieselregen') : t('Rain', 'Regen')]
  return ['clear', '']
}

// iOS 13+ asks before a page may read motion; Android and others do not.
function tiltNeedsAsking() {
  return typeof DeviceOrientationEvent !== 'undefined' && typeof (DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission === 'function'
}

/**
 * Moves the sky layers a few pixels against the tilt, smoothed, on the GPU (the `translate`
 * property, set only on the sky layers, so nothing else is restyled). Off with reduced motion.
 */
let tiltStop: (() => void) | null = null
function tilt(on: boolean) {
  tiltStop?.()
  tiltStop = null
  if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let base: [number, number] | null = null
  let want: [number, number] = [0, 0]
  let now: [number, number] = [0, 0]
  let raf = 0
  const frame = () => {
    raf = 0
    now = [now[0] + (want[0] - now[0]) * 0.12, now[1] + (want[1] - now[1]) * 0.12]
    document.querySelectorAll<HTMLElement>('.backdrop').forEach((el) => (el.style.translate = `${now[0].toFixed(1)}px ${now[1].toFixed(1)}px`))
    document.querySelectorAll<HTMLElement>('.weather').forEach((el) => (el.style.translate = `${(now[0] * 1.8).toFixed(1)}px ${(now[1] * 1.8).toFixed(1)}px`))
    if (Math.abs(want[0] - now[0]) + Math.abs(want[1] - now[1]) > 0.1) raf = requestAnimationFrame(frame)
  }
  const on_ = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return
    // Relative to how the phone was held when the page opened, and drifting back to it slowly.
    if (!base) base = [e.gamma, e.beta]
    base = [base[0] + (e.gamma - base[0]) * 0.004, base[1] + (e.beta - base[1]) * 0.004]
    const k = 0.9
    const cap = 18
    want = [Math.max(-cap, Math.min(cap, -(e.gamma - base[0]) * k)), Math.max(-cap, Math.min(cap, -(e.beta - base[1]) * k))]
    if (!raf) raf = requestAnimationFrame(frame)
  }
  addEventListener('deviceorientation', on_)
  tiltStop = () => {
    removeEventListener('deviceorientation', on_)
    cancelAnimationFrame(raf)
    document.querySelectorAll<HTMLElement>('.backdrop, .weather').forEach((el) => (el.style.translate = ''))
  }
}
