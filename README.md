# Timi

Write the way you text yourself, then shape it by moving the bubbles: a speech, a toast, an essay, a poem, a talk.

Each thought you send is a fragment; together they make a piece. Hold a fragment to move it, pause it over another to join them, press Return twice inside one to split it, press Return in an empty one for a pause of a second per Return, mark pauses inside a fragment the way speakers do (`/` a breath of half a second, `//` a pause of two, `///` a long one of three; a slash only counts with spaces around it), format with `**bold**`, `*italic*`, `__underline__` and `- ` lists (or the buttons behind the chevron; pasted Markdown with `#` headings turns into sections and fragments), add directions to yourself in square brackets, like `[smile]` or `[raise glass]` (Direction, behind the chevron by the field, puts them in; they don’t count towards the time and can be hidden while rehearsing), swipe left to park an idea for later, swipe right to rewrite it in the message field, and shake one while dragging to throw it away. Read mode shows the piece as text, with a rehearsal timer, and saves it as a Word file.

**One field.** The field on the welcome screen starts a new piece when you send, and searches as you type, through every piece at once: titles, fragments, parked ideas and fragments that only exist in an earlier version. Type `/` in the message box to reuse a fragment: it suggests ones from your other pieces that fit what you're writing, and searches all of them as you keep typing. A slash anywhere else is just a slash, and `//` writes one at the start.

**Deutsch und Englisch.** Timi is in English; choose German under ⋯ → Language. Each fragment is recognised as German or English, so spellcheck and hyphenation fit, and search finds Grüße when you type gruesse or grusse.

**Versions.** Every pause in your editing is kept as a version, so you can go back in time and restore a piece as it was.

**Private by design.** Timi has no account. Everything you write is kept in your browser's local storage on your device. It leaves the device only when you copy a backup, export a file, or switch on sync, and then only encrypted.

**Sync, end-to-end encrypted.** ⋯ → Sync devices. One device shows a code; your phone scans it (in Timi, not the camera app, since a home-screen app on iPhone keeps its own storage). From then on both devices keep the same pieces, even if only one is open at a time. Pair more devices the same way, from any device that already syncs. A computer never needs its camera: it can show a 12-character code to type instead. Before anything is shared, the device you add shows a 4-digit number and the other one asks you to confirm it; the code works once, for 2 minutes. The list of devices shows each one; removing one moves all others to a new key it never gets. **Backup:** even a single device can back up its pieces, encrypted, and get them back after the browser's data was cleared, with a 52-character recovery key the person keeps.

- The devices share a random 256-bit secret. It travels only inside the QR code, never to a server.
- Pieces are compressed, padded and sealed with AES-256-GCM on the device. The relay in between (a small Cloudflare Worker, in `sync-server/`) stores one sealed box per mailbox. It can't read it, and it can't tell one person's box from another's.
- The relay only lets devices that hold the secret read or write the box; it keeps a hash of their token, not the token.
- The first sync of a device merges: nothing is lost, and the sample piece counts once. After that, edits on different devices are joined fragment by fragment; deleting a piece deletes it everywhere, and Versions or Undo bring it back.
- Lost a phone? On another device: Sync devices → Remove all devices. Every device stops syncing and keeps what it has; then pair yours again.

## Install it

Open https://timi.zawodsky.cc/app/, then:

- **iPhone and iPad (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** ⋮ → Install app.
- **Mac:** Safari → File → Add to Dock, or Chrome/Edge → Install Timi (icon in the address bar).
- **Windows:** Edge or Chrome → Install Timi (icon in the address bar).

It works offline once it has been opened.

## Hosting

Everything runs on Cloudflare.

- **https://timi.zawodsky.cc**: the landing page at `/`, the app at `/app/`. Static files only, served by a Worker with static assets (`wrangler.jsonc`), with strict security headers written at build (`scripts/headers.mjs` → `dist/_headers`): a Content Security Policy that allows only Timi's own scripts and the two servers it talks to, no framing, no referrer, long caching for the built files. Its own address keeps Timi's local storage apart from every other site.
- **https://timi-sync.zawodsky.cc**: the sync relay (`sync-server/`). It accepts calls only from Timi's address, limits each mailbox to 1.5 MB and each network address to 300 requests a minute.

Every push to `main` builds and deploys both (`.github/workflows/deploy.yml`). It needs one repository secret, `CLOUDFLARE_API_TOKEN`: a Cloudflare API token from the **Edit Cloudflare Workers** template (My Profile → API Tokens → Create Token), saved under Settings → Secrets and variables → Actions.

To run your own copy, change the domains in `wrangler.jsonc`, `sync-server/wrangler.toml`, `ALLOWED` in `sync-server/src/index.ts` and the default `RELAY` in `src/sync.ts` (or build with `VITE_SYNC_URL`). Testing locally: `cd sync-server && npm install && npm run dev`, then build Timi with `VITE_SYNC_URL=http://localhost:8787`.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # into dist/: the landing page (index.html) and the app (app/)
```

## Made with

- [Liquid Glass](https://github.com/bilalgursen/liquid-glass) by Bilal Gürsen (MIT): the glass controls, menus, dialogs and toasts, drawn with WebGL2. Its files are copied unchanged into `src/components/liquid-glass/`, with its license and source commit.
- React, Vite, Tailwind CSS and Hugeicons.
