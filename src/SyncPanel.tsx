// The "Sync devices" dialog: show a code, scan a code, and what sync is doing.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { toast } from '@/components/liquid-glass/glass-toast'
import qrcode from 'qrcode-generator'
import { answer, parsePair, parseShort, prettyShort, showCode, sync, type Asking, type Pairing } from './sync'
import { t } from './i18n'

type Step = 'home' | 'show' | 'scan' | 'enter' | 'confirm' | 'remove' | 'drop' | 'key' | 'restore'
type Code = Parameters<typeof answer>[0]

let openWith: (step?: Step, code?: Code) => void = () => {}
/** Opens the dialog; with a code from a link, asks before joining. */
export const openSync = (code?: NonNullable<ReturnType<typeof parsePair>>) => openWith(code ? 'confirm' : undefined, code)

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
      : t('Only on this device. Back it up', 'Nur auf diesem Gerät. Sichern')
  if (!sync.keySaved && sync.status !== 'syncing') return t('Synced. Save your recovery key', 'Abgeglichen. Speichere deinen Wiederherstellungsschlüssel')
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

/** When a device last checked in: the hour is enough. */
const seen = (at: number) => {
  const h = (Date.now() - at) / 3600e3
  if (h < 1.5) return t('Active now', 'Gerade aktiv')
  if (h < 24) return t(`${Math.round(h)} h ago`, `vor ${Math.round(h)} Std.`)
  const d = Math.round(h / 24)
  return d === 1 ? t('Yesterday', 'Gestern') : t(`${d} days ago`, `vor ${d} Tagen`)
}

const joined = () => toast.success(t('Devices synced', 'Geräte abgeglichen'), { description: t('Changes now reach every paired device.', 'Änderungen erreichen jetzt jedes gekoppelte Gerät.') })
const failed = (e: unknown) => {
  const m = String((e as Error)?.message || e)
  if (m === 'cancelled') return
  toast.error(
    m === 'declined'
      ? t('The other device said no', 'Das andere Gerät hat abgelehnt')
      : m === 'expired' || m === 'used'
        ? t('That code has expired', 'Dieser Code ist abgelaufen')
        : t('Couldn’t pair', 'Koppeln hat nicht geklappt'),
    { description: t('Show a new code on the other device and try again.', 'Zeig auf dem anderen Gerät einen neuen Code und versuch es noch einmal.') },
  )
}

function QR({ text }: { text: string }) {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  return <div className="qr" data-link={text} aria-label={t('Pairing code', 'Kopplungscode')} dangerouslySetInnerHTML={{ __html: q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }} />
}

/** A countdown to when the code stops working. */
function Left({ until }: { until: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(i)
  }, [])
  const s = Math.max(0, Math.round((until - Date.now()) / 1000))
  return <>{`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}</>
}

function Shown({ onDone }: { onDone: () => void }) {
  const [typed, setTyped] = useState(false)
  const [p, setP] = useState<Pairing | null>(null)
  const [asking, setAsking] = useState<Asking | null>(null)
  const [gen, setGen] = useState(0)
  useEffect(() => {
    let live = true
    setAsking(null)
    const pairing = showCode(typed, (a) => live && setAsking(a))
    setP(pairing)
    pairing.done.then(
      () => (joined(), onDone()),
      (e) => {
        if (!live) return // replaced by another code
        // A code that ran out quietly makes way for a fresh one.
        if (String(e?.message) === 'expired') setGen((g) => g + 1)
        else (failed(e), onDone())
      },
    )
    return () => {
      live = false
      pairing.cancel()
    }
  }, [typed, gen])
  if (asking)
    return (
      <>
        <GlassDialogDescription>
          {t(`“${asking.name || 'A device'}” wants to sync. Add it only if it shows this number:`, `„${asking.name || 'Ein Gerät'}“ möchte abgleichen. Füge es nur hinzu, wenn es diese Zahl zeigt:`)}
        </GlassDialogDescription>
        <p className="sync-code">{asking.check}</p>
        <div className="sync-pair">
          <button type="button" onClick={asking.no}>
            {t('Not mine', 'Nicht meins')}
          </button>
          <button type="button" className="main" onClick={asking.yes}>
            {t('Add device', 'Gerät hinzufügen')}
          </button>
        </div>
      </>
    )
  if (!p) return null
  const life = (
    <>
      {' '}
      {t('Works for', 'Gilt noch')} <Left until={p.until} />.
    </>
  )
  if (p.code)
    return (
      <>
        <p className="sync-code" aria-label={t('Pairing code', 'Kopplungscode')}>
          {prettyShort(p.code)}
        </p>
        <p className="sync-note">
          {t('On the other device, open Timi, then ⋯ → Sync devices → Enter code.', 'Öffne Timi auf dem anderen Gerät, dann ⋯ → Geräte abgleichen → Code eingeben.')}
          {life}
        </p>
      </>
    )
  return (
    <>
      <QR text={p.link} />
      <p className="sync-note">
        {t('On your phone, open Timi, tap ⋯ → Sync devices → Scan code.', 'Öffne Timi auf dem Handy und tippe auf ⋯ → Geräte abgleichen → Code scannen.')}
        {life}
      </p>
      <button type="button" className="sync-link" onClick={() => setTyped(true)}>
        {t('No camera on the other device? Show a code to type', 'Keine Kamera am anderen Gerät? Code zum Eintippen zeigen')}
      </button>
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
        setErr(t('Timi can’t use the camera. Allow it in Settings, or type the code from the other device below.', 'Timi darf die Kamera nicht nutzen. Erlaube es in den Einstellungen oder tippe unten den Code vom anderen Gerät ein.'))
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

/** Takes a typed code or a pasted link. */
function Paste({ onCode, focus }: { onCode: (c: Code) => void; focus?: boolean }) {
  const [v, setV] = useState('')
  return (
    <input
      className={`sync-paste ${focus ? 'big' : ''}`}
      value={v}
      autoFocus={focus}
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      placeholder={focus ? 'XXXX-XXXX-XXXX' : t('…or type the code', '…oder tippe den Code ein')}
      aria-label={t('Pairing code', 'Kopplungscode')}
      onChange={(e) => {
        setV(e.target.value)
        const link = parsePair(e.target.value)
        const typed = parseShort(e.target.value)
        if (link) onCode(link)
        else if (typed) onCode({ typed })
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
  const [digits, setDigits] = useState('')
  const [drop, setDrop] = useState<{ id: string; name: string } | null>(null)
  const [keyText, setKeyText] = useState('')
  openWith = (st = 'home', c) => {
    setStep(st)
    setCode(c ?? null)
    setOpen(true)
  }
  const close = () => setOpen(false)
  const join = async (c: Code) => {
    setWorking(true)
    setDigits('')
    try {
      await answer(c, setDigits)
      joined()
      close()
    } catch (e) {
      failed(e)
      setStep('home')
    } finally {
      setWorking(false)
      setDigits('')
    }
  }

  let title = t('Sync devices', 'Geräte abgleichen')
  let body: React.ReactNode
  let foot: React.ReactNode
  const cancel = <GlassDialogClose>{t('Cancel', 'Abbrechen')}</GlassDialogClose>
  const back = (
    <GlassDialogClose type="submit" onClick={() => setStep('home')}>
      {t('Back', 'Zurück')}
    </GlassDialogClose>
  )

  if (!s.available) {
    body = <GlassDialogDescription>{t('Sync isn’t switched on for this copy of Timi yet.', 'Der Abgleich ist für diese Timi-Version noch nicht eingeschaltet.')}</GlassDialogDescription>
    foot = <GlassDialogClose variant="solid">{t('OK', 'OK')}</GlassDialogClose>
  } else if (step === 'show') {
    title = t('Add a device', 'Gerät hinzufügen')
    body = <Shown onDone={close} />
    foot = cancel
  } else if (step === 'scan') {
    title = t('Scan the code', 'Code scannen')
    body = working ? (
      digits ? (
        <>
          <GlassDialogDescription>{t('Confirm on the other device. It shows the same number:', 'Bestätige auf dem anderen Gerät. Es zeigt dieselbe Zahl:')}</GlassDialogDescription>
          <p className="sync-code">{digits}</p>
        </>
      ) : (
        <p className="sync-note">{t('Pairing…', 'Wird gekoppelt…')}</p>
      )
    ) : <Scanner onCode={(c) => void join(c)} />
    foot = cancel
  } else if (step === 'enter') {
    title = t('Enter the code', 'Code eingeben')
    body = working ? (
      digits ? (
        <>
          <GlassDialogDescription>{t('Confirm on the other device. It shows the same number:', 'Bestätige auf dem anderen Gerät. Es zeigt dieselbe Zahl:')}</GlassDialogDescription>
          <p className="sync-code">{digits}</p>
        </>
      ) : (
        <p className="sync-note">{t('Pairing…', 'Wird gekoppelt…')}</p>
      )
    ) : (
      <>
        <p className="sync-note">{t('On the other device: ⋯ → Sync devices → Show code, then “Show a code to type”.', 'Auf dem anderen Gerät: ⋯ → Geräte abgleichen → Code zeigen, dann „Code zum Eintippen zeigen“.')}</p>
        <Paste focus onCode={(c) => void join(c)} />
      </>
    )
    foot = cancel
  } else if (step === 'confirm' && code) {
    title = t('Sync with this device?', 'Mit diesem Gerät abgleichen?')
    body = (
      <GlassDialogDescription>
        {t('Your pieces will be shared with the device that showed this code, and its pieces with you. Only continue if that device is yours. It will ask you to confirm.', 'Deine Texte werden mit dem Gerät geteilt, das diesen Code gezeigt hat, und seine mit dir. Mach nur weiter, wenn es dein Gerät ist. Es fragt dich dann zur Bestätigung.')}
      </GlassDialogDescription>
    )
    foot = (
      <>
        {cancel}
        <GlassDialogClose type="submit" variant="solid" onClick={() => (setStep('scan'), void join(code))}>
          {t('Sync', 'Abgleichen')}
        </GlassDialogClose>
      </>
    )
  } else if (step === 'key' && s.on) {
    title = t('Your recovery key', 'Dein Wiederherstellungsschlüssel')
    body = (
      <>
        <GlassDialogDescription>
          {t(
            'With this key you get your speeches back on any device, even after your browser’s data was cleared. Keep it where you keep passwords. Anyone who has it can read your speeches.',
            'Mit diesem Schlüssel bekommst du deine Reden auf jedem Gerät zurück, auch wenn die Browserdaten gelöscht wurden. Bewahr ihn dort auf, wo du Passwörter aufbewahrst. Wer ihn hat, kann deine Reden lesen.',
          )}
        </GlassDialogDescription>
        <p className="sync-key" aria-label={t('Recovery key', 'Wiederherstellungsschlüssel')}>
          {s.recoveryKey}
        </p>
        <button
          type="button"
          className="sync-link"
          onClick={() =>
            navigator.clipboard.writeText(s.recoveryKey).then(
              () => toast(t('Recovery key copied', 'Schlüssel kopiert'), { description: t('Paste it into your password manager or a safe note.', 'Füg ihn in deinen Passwortmanager oder eine sichere Notiz ein.') }),
              () => {},
            )
          }
        >
          {t('Copy', 'Kopieren')}
        </button>
      </>
    )
    foot = (
      <>
        {back}
        <GlassDialogClose type="submit" variant="solid" onClick={() => (sync.markSaved(), setStep('home'))}>
          {t('I saved it', 'Gespeichert')}
        </GlassDialogClose>
      </>
    )
  } else if (step === 'restore') {
    title = t('Restore your speeches', 'Reden wiederherstellen')
    body = (
      <>
        <GlassDialogDescription>{t('Enter the recovery key you saved.', 'Gib den Wiederherstellungsschlüssel ein, den du gespeichert hast.')}</GlassDialogDescription>
        <textarea
          className="sync-paste big key"
          rows={3}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label={t('Recovery key', 'Wiederherstellungsschlüssel')}
          value={keyText}
          onChange={(e) => setKeyText(e.target.value)}
        />
        {working && <p className="sync-note">{t('Restoring…', 'Wird wiederhergestellt…')}</p>}
      </>
    )
    foot = (
      <>
        {back}
        <GlassDialogClose
          type="submit"
          variant="solid"
          onClick={async () => {
            setWorking(true)
            try {
              await sync.restore(keyText)
              setKeyText('')
              toast.success(t('Your speeches are back', 'Deine Reden sind zurück'))
              close()
            } catch (e) {
              const m = String((e as Error)?.message)
              toast.error(
                m === 'format'
                  ? t('That isn’t a recovery key', 'Das ist kein Wiederherstellungsschlüssel')
                  : m === 'none'
                    ? t('No backup found for this key', 'Zu diesem Schlüssel gibt es keine Sicherung')
                    : m === 'old'
                      ? t('This key was replaced when a device was removed. Use the newer one.', 'Dieser Schlüssel wurde ersetzt, als ein Gerät entfernt wurde. Nimm den neueren.')
                      : t('Couldn’t reach the sync relay', 'Das Abgleich-Relay ist nicht erreichbar'),
              )
            } finally {
              setWorking(false)
            }
          }}
        >
          {t('Restore', 'Wiederherstellen')}
        </GlassDialogClose>
      </>
    )
  } else if (step === 'drop' && drop) {
    title = t(`Remove “${drop.name}”?`, `„${drop.name}“ entfernen?`)
    body = (
      <GlassDialogDescription>
        {t('It stops syncing and keeps only what it already has. Your other devices move on with a new key it never gets.', 'Es gleicht nicht mehr ab und behält nur, was es schon hat. Deine anderen Geräte machen mit einem neuen Schlüssel weiter, den es nie bekommt.')}
      </GlassDialogDescription>
    )
    foot = (
      <>
        <GlassDialogClose type="submit" onClick={() => setStep('home')}>
          {t('Back', 'Zurück')}
        </GlassDialogClose>
        <GlassDialogClose
          variant="solid"
          action={() =>
            sync.remove(drop.id).then(
              () => toast(t(`“${drop.name}” removed`, `„${drop.name}“ entfernt`)),
              () => toast.error(t('Couldn’t reach the sync relay', 'Das Abgleich-Relay ist nicht erreichbar')),
            )
          }
        >
          {t('Remove', 'Entfernen')}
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
        <span>{phone() ? t('For your other device', 'Für dein anderes Gerät') : t('Scan it with your phone', 'Scanne ihn mit dem Handy')}</span>
      </button>
    )
    // A computer never needs its camera: the phone scans, and between computers you type a code.
    const scan = phone() ? (
      <button key="scan" type="button" className="sync-choice main" onClick={() => setStep('scan')}>
        <b>{t('Scan code', 'Code scannen')}</b>
        <span>{t('Shown on your computer or another phone', 'Auf dem Computer oder einem anderen Handy')}</span>
      </button>
    ) : (
      <button key="scan" type="button" className="sync-choice" onClick={() => setStep('enter')}>
        <b>{t('Enter code', 'Code eingeben')}</b>
        <span>{t('Shown on another device', 'Auf einem anderen Gerät angezeigt')}</span>
      </button>
    )
    body = (
      <>
        <GlassDialogDescription>
          {s.on
            ? syncLine()
            : t('Keep your pieces on all your devices. They’re encrypted on this device before they leave it; the relay in between can’t read them. No account needed.', 'Hab deine Texte auf all deinen Geräten. Sie werden auf diesem Gerät verschlüsselt, bevor sie es verlassen; das Relay dazwischen kann sie nicht lesen. Ohne Konto.')}
        </GlassDialogDescription>
        {!navigator.onLine && (
          <p className="sync-note">
            {t('You’re offline. Adding a device or restoring needs a connection; your pieces sync once you’re back.', 'Du bist offline. Geräte hinzufügen oder wiederherstellen braucht eine Verbindung; deine Texte werden abgeglichen, sobald du wieder online bist.')}
          </p>
        )}
        {s.on && !s.keySaved && (
          <button type="button" className="sync-choice main warn" onClick={() => setStep('key')}>
            <b>{t('Save your recovery key', 'Wiederherstellungsschlüssel speichern')}</b>
            <span>{t('So clearing your browser can’t take your speeches', 'Damit gelöschte Browserdaten deine Reden nicht mitnehmen')}</span>
          </button>
        )}
        <div className="sync-choices">{phone() ? [scan, show] : [show, scan]}</div>
        {!s.on && (
          <div className="sync-choices">
            <button type="button" className="sync-choice" onClick={() => (sync.backup(), setStep('key'))}>
              <b>{t('Back up this device', 'Dieses Gerät sichern')}</b>
              <span>{t('Encrypted, with a recovery key only you keep', 'Verschlüsselt, mit einem Schlüssel, den nur du hast')}</span>
            </button>
            <button type="button" className="sync-choice" onClick={() => setStep('restore')}>
              <b>{t('Restore', 'Wiederherstellen')}</b>
              <span>{t('With your recovery key', 'Mit deinem Wiederherstellungsschlüssel')}</span>
            </button>
          </div>
        )}
        <a className="sync-link" href="../faq/#sync" target="_blank" rel="noopener">
          {t('How your data is protected', 'Wie deine Daten geschützt sind')}
        </a>
        {s.on && s.devices.length > 0 && (
          <ul className="sync-devices" aria-label={t('Devices', 'Geräte')}>
            {s.devices.map((d) => (
              <li key={d.id}>
                <span>
                  {d.me ? (
                    <input
                      className="sync-name"
                      defaultValue={d.name}
                      aria-label={t('Name of this device', 'Name dieses Geräts')}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={(e) => e.target.value.trim() !== d.name && void sync.rename(e.target.value)}
                    />
                  ) : (
                    <b>{d.name}</b>
                  )}
                  <small>{d.me ? t('This device · tap the name to change it', 'Dieses Gerät · tippe auf den Namen, um ihn zu ändern') : seen(d.seen)}</small>
                </span>
                {!d.me && (
                  <button type="button" onClick={() => (setDrop(d), setStep('drop'))}>
                    {t('Remove', 'Entfernen')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {s.on && (
          <div className="sync-more">
            <button type="button" onClick={() => void sync.now()}>
              {t('Sync now', 'Jetzt abgleichen')}
            </button>
            {s.keySaved && (
              <button type="button" onClick={() => setStep('key')}>
                {t('Show recovery key', 'Wiederherstellungsschlüssel zeigen')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void sync.leave()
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
