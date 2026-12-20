// The "Sync devices" dialog: show a code, scan a code, and what sync is doing.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import qrcode from 'qrcode-generator'
import { answer, parsePair, showCode, sync, type Pairing } from './sync'
import { t } from './i18n'

type Step = 'home' | 'show' | 'scan' | 'confirm' | 'remove'
type Code = NonNullable<ReturnType<typeof parsePair>>

let openWith: (step?: Step, code?: Code) => void = () => {}
/** Opens the dialog; with a code from a link, asks before joining. */
export const openSync = (code?: Code) => openWith(code ? 'confirm' : undefined, code)

const phone = () => matchMedia('(pointer: coarse)').matches
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function useSync() {
  useSyncExternalStore(sync.subscribe, sync.version)
  return sync
}

/** One line on the home screen about where the pieces are. */
export function syncLine() {
  if (!sync.on)
    return sync.status === 'removed'
      ? t('This device was removed from sync. Everything stays here.', 'Dieses Gerät wurde aus dem Abgleich entfernt. Alles bleibt hier.')
      : t('Everything stays on this device.', 'Alles bleibt auf diesem Gerät.')
  switch (sync.status) {
    case 'ok':
      return t(`Synced, end-to-end encrypted · ${clock(sync.last)}`, `Abgeglichen, Ende-zu-Ende verschlüsselt · ${clock(sync.last)}`)
    case 'offline':
      return t('Offline. Syncs when you’re back.', 'Offline. Wird abgeglichen, sobald du wieder online bist.')
    case 'error':
      return t('Sync paused, trying again soon.', 'Abgleich pausiert, gleich neuer Versuch.')
    default:
      return t('Syncing…', 'Wird abgeglichen…')
  }
}

const joined = () => toast.success(t('Devices synced', 'Geräte abgeglichen'), { description: t('Changes now reach every paired device.', 'Änderungen erreichen jetzt jedes gekoppelte Gerät.') })
const failed = (e: unknown) => {
  const m = String((e as Error)?.message || e)
  if (m === 'cancelled') return
  toast.error(
    m === 'expired' || m === 'used' ? t('That code has expired', 'Dieser Code ist abgelaufen') : t('Couldn’t pair', 'Koppeln hat nicht geklappt'),
    { description: t('Show a new code on the other device and try again.', 'Zeig auf dem anderen Gerät einen neuen Code und versuch es noch einmal.') },
  )
}

function QR({ text }: { text: string }) {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  return <div className="qr" data-link={text} aria-label={t('Pairing code', 'Kopplungscode')} dangerouslySetInnerHTML={{ __html: q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }} />
}

function Shown({ onDone }: { onDone: () => void }) {
  const [p, setP] = useState<Pairing | null>(null)
  useEffect(() => {
    const pairing = showCode()
    setP(pairing)
    pairing.done.then(() => (joined(), onDone()), failed)
    return () => pairing.cancel()
  }, [])
  if (!p) return null
  return (
    <>
      <QR text={p.link} />
      <p className="sync-note">
        {t('On your phone, open Timi, tap ⋯ → Sync devices → Scan code. The code works for 10 minutes.', 'Öffne Timi auf dem Handy und tippe auf ⋯ → Geräte abgleichen → Code scannen. Der Code gilt 10 Minuten.')}
      </p>
    </>
  )
}

function Scanner({ onCode }: { onCode: (c: Code) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let stream: MediaStream | null = null
    let raf = 0
    let done = false
    ;(async () => {
      try {
        const [{ default: jsQR }, s] = await Promise.all([import('jsqr'), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })])
        stream = s
        if (done) return s.getTracks().forEach((x) => x.stop())
        const v = video.current!
        v.srcObject = s
        await v.play()
        const c = document.createElement('canvas')
        const g = c.getContext('2d', { willReadFrequently: true })!
        const tick = () => {
          if (done) return
          if (v.videoWidth) {
            const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight))
            c.width = Math.round(v.videoWidth * k)
            c.height = Math.round(v.videoHeight * k)
            g.drawImage(v, 0, 0, c.width, c.height)
            const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })
            const code = hit && parsePair(hit.data)
            if (code) {
              done = true
              navigator.vibrate?.(10)
              return onCode(code)
            }
          }
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch {
        setErr(t('Timi can’t use the camera. Allow it in Settings, or paste the link from the other device below.', 'Timi darf die Kamera nicht nutzen. Erlaube es in den Einstellungen oder füge unten den Link vom anderen Gerät ein.'))
      }
    })()
    return () => {
      done = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((x) => x.stop())
    }
  }, [])
  return (
    <>
      {err ? <p className="sync-note">{err}</p> : <video ref={video} className="scan" playsInline muted aria-label={t('Camera', 'Kamera')} />}
      <Paste onCode={onCode} />
    </>
  )
}

function Paste({ onCode }: { onCode: (c: Code) => void }) {
  const [v, setV] = useState('')
  return (
    <input
      className="sync-paste"
      value={v}
      placeholder={t('…or paste the link here', '…oder füge hier den Link ein')}
      aria-label={t('Pairing link', 'Kopplungslink')}
      onChange={(e) => {
        setV(e.target.value)
        const code = parsePair(e.target.value)
        if (code) onCode(code)
      }}
    />
  )
}

export function SyncDialog() {
  const s = useSync()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('home')
  const [code, setCode] = useState<Code | null>(null)
  const [working, setWorking] = useState(false)
  openWith = (st = 'home', c) => {
    setStep(st)
    setCode(c ?? null)
    setOpen(true)
  }
  const close = () => setOpen(false)
  const join = async (c: Code) => {
    setWorking(true)
    try {
      await answer(c)
      joined()
      close()
    } catch (e) {
      failed(e)
      setStep('home')
    } finally {
      setWorking(false)
    }
  }

  let title = t('Sync devices', 'Geräte abgleichen')
  let body: React.ReactNode
  let foot: React.ReactNode
  const cancel = <GlassDialogClose>{t('Cancel', 'Abbrechen')}</GlassDialogClose>

  if (!s.available) {
    body = <GlassDialogDescription>{t('Sync isn’t switched on for this copy of Timi yet.', 'Der Abgleich ist für diese Timi-Version noch nicht eingeschaltet.')}</GlassDialogDescription>
    foot = <GlassDialogClose variant="solid">{t('OK', 'OK')}</GlassDialogClose>
  } else if (step === 'show') {
    title = t('Scan this with your phone', 'Scanne das mit deinem Handy')
    body = <Shown onDone={close} />
    foot = cancel
  } else if (step === 'scan') {
    title = t('Scan the code', 'Code scannen')
    body = working ? <p className="sync-note">{t('Pairing…', 'Wird gekoppelt…')}</p> : <Scanner onCode={(c) => void join(c)} />
    foot = cancel
  } else if (step === 'confirm' && code) {
    title = t('Sync with this device?', 'Mit diesem Gerät abgleichen?')
    body = (
      <GlassDialogDescription>
        {t('Your pieces will be shared with the device that showed this code, and its pieces with you. Only continue if that device is yours.', 'Deine Texte werden mit dem Gerät geteilt, das diesen Code gezeigt hat, und seine mit dir. Mach nur weiter, wenn es dein Gerät ist.')}
      </GlassDialogDescription>
    )
    foot = (
      <>
        {cancel}
        <GlassDialogClose variant="solid" action={() => join(code)}>
          {t('Sync', 'Abgleichen')}
        </GlassDialogClose>
      </>
    )
  } else if (step === 'remove') {
    title = t('Remove all devices?', 'Alle Geräte entfernen?')
    body = (
      <GlassDialogDescription>
        {t('Every device stops syncing, a lost phone too. Each keeps the pieces it has. This device starts over on its own; add your other devices again with a new code.', 'Jedes Gerät hört auf abzugleichen, auch ein verlorenes Handy. Jedes behält die Texte, die es hat. Dieses Gerät fängt allein neu an; füge deine anderen Geräte mit einem neuen Code wieder hinzu.')}
      </GlassDialogDescription>
    )
    foot = (
      <>
        {cancel}
        <GlassDialogClose
          variant="solid"
          action={() =>
            sync.removeAll().then(
              () => toast(t('All other devices removed', 'Alle anderen Geräte entfernt')),
              () => toast.error(t('Couldn’t reach the sync relay', 'Das Abgleich-Relay ist nicht erreichbar')),
            )
          }
        >
          {t('Remove', 'Entfernen')}
        </GlassDialogClose>
      </>
    )
  } else {
    const show = (
      <button key="show" type="button" className={`sync-choice ${phone() ? '' : 'main'}`} onClick={() => setStep('show')}>
        <b>{s.on ? t('Add a device', 'Gerät hinzufügen') : t('Show code', 'Code zeigen')}</b>
        <span>{t('Scan it with your phone', 'Scanne ihn mit dem Handy')}</span>
      </button>
    )
    const scan = (
      <button key="scan" type="button" className={`sync-choice ${phone() ? 'main' : ''}`} onClick={() => setStep('scan')}>
        <b>{t('Scan code', 'Code scannen')}</b>
        <span>{t('Shown on your computer or another phone', 'Auf dem Computer oder einem anderen Handy')}</span>
      </button>
    )
    body = (
      <>
        <GlassDialogDescription>
          {s.on
            ? syncLine()
            : t('Keep your pieces on all your devices. They’re encrypted on this device before they leave it; the relay in between can’t read them. No account needed.', 'Hab deine Texte auf all deinen Geräten. Sie werden auf diesem Gerät verschlüsselt, bevor sie es verlassen; das Relay dazwischen kann sie nicht lesen. Ohne Konto.')}
        </GlassDialogDescription>
        <div className="sync-choices">{phone() ? [scan, show] : [show, scan]}</div>
        {s.on && (
          <div className="sync-more">
            <button type="button" onClick={() => void sync.now()}>
              {t('Sync now', 'Jetzt abgleichen')}
            </button>
            <button
              type="button"
              onClick={() => {
                sync.leave()
                toast(t('This device stopped syncing', 'Dieses Gerät gleicht nicht mehr ab'), { description: t('Its pieces stay here.', 'Seine Texte bleiben hier.') })
              }}
            >
              {t('Stop syncing on this device', 'Abgleich auf diesem Gerät beenden')}
            </button>
            <button type="button" className="danger" onClick={() => setStep('remove')}>
              {t('Remove all devices…', 'Alle Geräte entfernen…')}
            </button>
          </div>
        )}
      </>
    )
    foot = <GlassDialogClose variant="solid">{t('Done', 'Fertig')}</GlassDialogClose>
  }

  return (
    <GlassDialog open={open} onOpenChange={(o) => setOpen(o)}>
      <GlassDialogContent>
        <GlassDialogTitle>{title}</GlassDialogTitle>
        {open && body}
        <GlassDialogFooter>{foot}</GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
