import { lazy, Suspense } from 'react'
import { de, setLang } from '../i18n'
import { BarFace, type BarProps } from './BarFace'

// Questions about privacy and safety, answered plainly. Keep it true to what the code does.

const Bar = lazy(() => import('./Bar'))
const APP = '../app/'
const SOURCE = 'https://github.com/franklington/timi'

type QA = [string, string[]]
type Group = { id: string; h: string; qs: QA[] }

const EN: { title: string; sub: string; groups: Group[]; open: string; other: string; home: string; source: string } = {
  title: 'Your words, safe.',
  sub: 'How Timi handles what you write, in plain words.',
  open: 'Open Timi',
  other: 'Deutsch',
  home: 'Timi',
  source: 'Source on GitHub',
  groups: [
    {
      id: 'speeches',
      h: 'Your speeches',
      qs: [
        ['Where are my speeches stored?', ['Only on your device, in the storage your browser keeps for Timi. There is no account and no server with a readable copy.']],
        [
          'Who can read them?',
          [
            'Anyone who can use your unlocked phone or computer, just like your notes or messages. Timi has no lock of its own; your device’s passcode and its built-in encryption protect them.',
            'Other websites can’t reach them. Timi loads nothing from other servers: no trackers, no ads, no outside fonts. The site’s security rules block any script that isn’t Timi’s own.',
          ],
        ],
        [
          'Can my speeches get lost?',
          [
            'That is the bigger risk. Unless you sync, your speeches live in one place. Clearing your browser’s data, or deleting Timi from your Home Screen, deletes them.',
            'Timi asks your browser to keep its storage. Chrome and Edge agree for installed or often used sites, Safari for apps on the Home Screen. In Safari without the Home Screen, a site you haven’t opened for seven days can lose its data.',
            'The safe way: in Sync devices, choose “Back up this device” and keep the recovery key in your password manager. Then even a cleared browser or a lost phone can’t take your speeches.',
          ],
        ],
        [
          'What is the recovery key?',
          [
            'A 52-character key that unlocks the encrypted backup of your speeches. Enter it on any device under Sync devices → Restore, and your speeches come back. Timi never sees it and can’t send you a new one, so keep it where you keep passwords.',
            'Anyone with the key can read your speeches. When you remove a device, the key changes and Timi asks you to save the new one.',
          ],
        ],
        ['What happens when I export?', ['Timi makes a Word file of the speech on your device and hands it to you. Nothing is uploaded.']],
      ],
    },
    {
      id: 'sync',
      h: 'Sync',
      qs: [
        [
          'How does sync work?',
          [
            'Before anything leaves your device, Timi encrypts it with AES-256. A small relay keeps one sealed box for your devices. The key travels only inside the pairing code, from your device to your device, never to the relay. So the relay can’t read your speeches, and neither can anyone who runs or breaks into it.',
          ],
        ],
        [
          'What does the relay see?',
          [
            'That a mailbox exists, roughly how big it is (padded to 4 KB steps), when it changes, and the internet addresses of the devices that use it. Not your text, not your titles, not how many speeches you have. The relay runs on Cloudflare.',
          ],
        ],
        [
          'Could someone pair with my code?',
          [
            'A code works once, for 2 minutes. Before anything is shared, the new device shows a 4-digit number and your device asks you to confirm it. Only then does the key travel, sealed so that only that one device can open it. Someone who saw your code over your shoulder can’t use it.',
          ],
        ],
        [
          'I lost a device. What now?',
          [
            'Open Sync devices on another device and remove it. Your other devices move on with a new key it never gets. It keeps what it already had, so lock or erase it too, for example with Find My.',
          ],
        ],
        ['Do I need an account?', ['No. No email, no password, nothing to sign up for.']],
        ['Does Timi work offline?', ['Yes, fully. After your first visit, Timi, this page and everything in them work without a connection. What you write while offline syncs once you’re back.']],
      ],
    },
    {
      id: 'more',
      h: 'Everything else',
      qs: [
        [
          'Does Timi know where I am?',
          ['Only if you turn on the weather backdrop. Then your location, rounded to about 11 km, goes to the weather service Open-Meteo, with nothing else. Otherwise, no.'],
        ],
        ['Does Timi track me?', ['No. No analytics, no cookies, no ads. Cloudflare, which hosts Timi, sees requests the way any web host does.']],
        ['Does Timi use my camera or microphone?', ['The camera only while you scan a pairing code, and only after you allow it. The microphone, never.']],
        [
          'Why should I trust the website?',
          ['With any web app, you trust the code the site serves. Timi’s code is open on GitHub, and every version is built and published from there, so anyone can check what it does.'],
        ],
      ],
    },
  ],
}

const DE: typeof EN = {
  title: 'Deine Worte, sicher.',
  sub: 'Wie Timi mit dem umgeht, was du schreibst, in einfachen Worten.',
  open: 'Timi öffnen',
  other: 'English',
  home: 'Timi',
  source: 'Quellcode auf GitHub',
  groups: [
    {
      id: 'speeches',
      h: 'Deine Reden',
      qs: [
        ['Wo werden meine Reden gespeichert?', ['Nur auf deinem Gerät, in dem Speicher, den dein Browser für Timi anlegt. Es gibt kein Konto und keinen Server mit einer lesbaren Kopie.']],
        [
          'Wer kann sie lesen?',
          [
            'Jede Person, die dein entsperrtes Handy oder deinen Computer benutzen kann, genau wie deine Notizen oder Nachrichten. Timi hat keine eigene Sperre; dein Gerätecode und die eingebaute Verschlüsselung schützen sie.',
            'Andere Websites kommen nicht an sie heran. Timi lädt nichts von fremden Servern: keine Tracker, keine Werbung, keine fremden Schriften. Die Sicherheitsregeln der Seite blockieren jedes Skript, das nicht von Timi stammt.',
          ],
        ],
        [
          'Können meine Reden verloren gehen?',
          [
            'Das ist das größere Risiko. Ohne Abgleich liegen deine Reden an einem einzigen Ort. Wenn du die Browserdaten löschst oder Timi vom Home-Bildschirm entfernst, sind sie weg.',
            'Timi bittet deinen Browser, seinen Speicher zu behalten. Chrome und Edge sagen bei installierten oder oft genutzten Seiten ja, Safari bei Apps auf dem Home-Bildschirm. In Safari ohne Home-Bildschirm kann eine Seite, die du sieben Tage nicht geöffnet hast, ihre Daten verlieren.',
            'Der sichere Weg: Wähle unter „Geräte abgleichen“ die Option „Dieses Gerät sichern“ und bewahre den Wiederherstellungsschlüssel in deinem Passwortmanager auf. Dann können dir weder gelöschte Browserdaten noch ein verlorenes Handy deine Reden nehmen.',
          ],
        ],
        [
          'Was ist der Wiederherstellungsschlüssel?',
          [
            'Ein Schlüssel aus 52 Zeichen, der die verschlüsselte Sicherung deiner Reden öffnet. Gib ihn auf irgendeinem Gerät unter „Geräte abgleichen“ → „Wiederherstellen“ ein, und deine Reden sind zurück. Timi sieht ihn nie und kann dir keinen neuen schicken; bewahre ihn also dort auf, wo du Passwörter aufbewahrst.',
            'Wer den Schlüssel hat, kann deine Reden lesen. Wenn du ein Gerät entfernst, ändert sich der Schlüssel, und Timi bittet dich, den neuen zu speichern.',
          ],
        ],
        ['Was passiert beim Exportieren?', ['Timi erstellt auf deinem Gerät eine Word-Datei der Rede und gibt sie dir. Es wird nichts hochgeladen.']],
      ],
    },
    {
      id: 'sync',
      h: 'Abgleich',
      qs: [
        [
          'Wie funktioniert der Abgleich?',
          [
            'Bevor etwas dein Gerät verlässt, verschlüsselt Timi es mit AES-256. Ein kleines Relay hält eine versiegelte Box für deine Geräte. Der Schlüssel reist nur im Kopplungscode, von deinem Gerät zu deinem Gerät, nie zum Relay. Das Relay kann deine Reden also nicht lesen, und auch niemand, der es betreibt oder einbricht.',
          ],
        ],
        [
          'Was sieht das Relay?',
          [
            'Dass es ein Postfach gibt, ungefähr wie groß es ist (aufgerundet in 4-KB-Schritten), wann es sich ändert und die Internetadressen der Geräte, die es nutzen. Nicht deinen Text, nicht deine Titel, nicht wie viele Reden du hast. Das Relay läuft bei Cloudflare.',
          ],
        ],
        [
          'Könnte sich jemand mit meinem Code koppeln?',
          [
            'Ein Code gilt einmal, für 2 Minuten. Bevor etwas geteilt wird, zeigt das neue Gerät eine 4-stellige Zahl, und dein Gerät bittet dich, sie zu bestätigen. Erst dann reist der Schlüssel, so versiegelt, dass nur dieses eine Gerät ihn öffnen kann. Wer deinen Code über die Schulter gesehen hat, kann damit nichts anfangen.',
          ],
        ],
        [
          'Ich habe ein Gerät verloren. Was nun?',
          [
            'Öffne auf einem anderen Gerät „Geräte abgleichen“ und entferne es. Deine anderen Geräte machen mit einem neuen Schlüssel weiter, den es nie bekommt. Was es schon hat, behält es; sperre oder lösche es also auch, zum Beispiel mit „Wo ist?“.',
          ],
        ],
        ['Brauche ich ein Konto?', ['Nein. Keine E-Mail, kein Passwort, keine Anmeldung.']],
        ['Funktioniert Timi offline?', ['Ja, vollständig. Nach deinem ersten Besuch funktionieren Timi, diese Seite und alles darin ohne Verbindung. Was du offline schreibst, wird abgeglichen, sobald du wieder online bist.']],
      ],
    },
    {
      id: 'more',
      h: 'Alles andere',
      qs: [
        [
          'Weiß Timi, wo ich bin?',
          ['Nur wenn du den Wetter-Hintergrund einschaltest. Dann geht dein Standort, auf etwa 11 km gerundet, an den Wetterdienst Open-Meteo, sonst nichts. Ansonsten nein.'],
        ],
        ['Verfolgt mich Timi?', ['Nein. Keine Analyse, keine Cookies, keine Werbung. Cloudflare, wo Timi liegt, sieht Anfragen wie jeder Webhoster.']],
        ['Nutzt Timi Kamera oder Mikrofon?', ['Die Kamera nur, während du einen Kopplungscode scannst, und erst nachdem du es erlaubst. Das Mikrofon nie.']],
        [
          'Warum sollte ich der Website vertrauen?',
          ['Bei jeder Web-App vertraust du dem Code, den die Seite ausliefert. Timis Code ist offen auf GitHub, und jede Version wird von dort gebaut und veröffentlicht. So kann jede Person nachsehen, was er tut.'],
        ],
      ],
    },
  ],
}

const L = de ? DE : EN

export default function Faq() {
  const bar: BarProps = { app: APP, openLabel: L.open, onTop: () => (location.href = '../') }
  return (
    <div className="lp">
      <div className="backdrop" />
      <div className="seam" />
      <nav className="topbar">
        <Suspense fallback={<BarFace.Plain {...bar} />}>
          <Bar {...bar} />
        </Suspense>
      </nav>
      <main className="faq">
        <header>
          <h1>{L.title}</h1>
          <p>{L.sub}</p>
        </header>
        {L.groups.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-h`}>
            <h2 id={`${g.id}-h`}>{g.h}</h2>
            {g.qs.map(([q, a]) => (
              <details key={q} open>
                <summary>{q}</summary>
                {a.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </details>
            ))}
          </section>
        ))}
      </main>
      <footer className="foot">
        <a href="../">{L.home}</a>
        <span aria-hidden="true">·</span>
        <button type="button" lang={de ? 'en' : 'de'} onClick={() => setLang(de ? 'en' : 'de')}>
          {L.other}
        </button>
        <span aria-hidden="true">·</span>
        <a href={SOURCE}>{L.source}</a>
      </footer>
    </div>
  )
}
