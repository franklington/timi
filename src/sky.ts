// The sky behind the bubbles. It follows the time of day, turns a little differently each day,
// and, only if you switch it on, takes on the weather where you are.
//
// Privacy: the weather is off until you choose it. Then your position is rounded to about 10 km
// before it is sent to Open-Meteo (no account, no key, no cookies), at most every 30 minutes.
// Nothing you write is ever sent.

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

const WKEY = 'timi.weather'
const WCACHE = 'timi.weather.last'

export const sky = {
  weatherOn: () => localStorage.getItem(WKEY) === '1',
  weather: null as Weather | null,
  label: '',
  listeners: new Set<() => void>(),

  paint() {
    const now = new Date()
    const h = now.getHours() + now.getMinutes() / 60
    const i = DAY.findIndex((m) => m.at > h) - 1
    const a = DAY[i]
    const b = DAY[i + 1]
    const t = (h - a.at) / (b.at - a.at)
    const ease = t * t * (3 - 2 * t)

    const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 6e4) / 864e5)
    const rnd = seeded(day * 7919)
    const shift = (rnd() - 0.5) * 36 // the day's own small turn of hue, ±18°

    const [tc, ta] = TINT[this.weather ?? 'clear']
    const root = document.documentElement.style
    for (let k = 0; k < 3; k++) {
      let c = mix(hex(a.c[k]), hex(b.c[k]), ease)
      c = turn(c, shift)
      c = mix(c, hex(tc), ta)
      root.setProperty(`--s${k + 1}`, css(c))
    }
    root.setProperty('--sbg', css(mix(mix(hex(a.bg), hex(b.bg), ease), hex(tc), ta * 0.35)))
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
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][media*="light"]')
    meta?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--sbg').trim() || '#eef2f9')
  },

  async fetchWeather(ask: boolean) {
    if (!this.weatherOn()) return
    const cached = JSON.parse(localStorage.getItem(WCACHE) || 'null') as { w: Weather; label: string; t: number } | null
    if (cached && Date.now() - cached.t < 30 * 6e4) {
      this.weather = cached.w
      this.label = cached.label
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
        this.emit('Location wasn’t allowed, so the sky follows the time of day only.')
      }
      return
    }
    const lat = pos.coords.latitude.toFixed(1)
    const lon = pos.coords.longitude.toFixed(1)
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`, { referrerPolicy: 'no-referrer', credentials: 'omit' })
      const j = await r.json()
      const [w, label] = kind(Number(j?.current?.weather_code))
      this.weather = w
      this.label = label
      localStorage.setItem(WCACHE, JSON.stringify({ w, label, t: Date.now() }))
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

  start() {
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
  if (code <= 1) return ['clear', code === 0 ? 'Clear' : 'Mostly clear']
  if (code <= 3) return ['clouds', code === 2 ? 'Partly cloudy' : 'Cloudy']
  if (code === 45 || code === 48) return ['fog', 'Fog']
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'Snow']
  if (code >= 95) return ['storm', 'Thunderstorm']
  if (code >= 51) return ['rain', code < 60 ? 'Drizzle' : 'Rain']
  return ['clear', '']
}
