# Timi

Write the way you text yourself, then shape it by moving the bubbles: a speech, a toast, an essay, a poem, a talk.

Each thought you send is a fragment; together they make a piece. Hold a fragment to move it, pause it over another to join them, press Return twice inside one to split it, and swipe to delete or to park an idea for later. Read mode shows the piece as text, with a rehearsal timer, and saves it as a Word file.

**One field.** The field on the welcome screen starts a new piece when you send, and searches as you type, through every piece at once: titles, fragments, parked ideas and fragments that only exist in an earlier version. Type `/` in the message box to reuse a fragment: it suggests ones from your other pieces that fit what you're writing, and searches all of them as you keep typing. A slash anywhere else is just a slash, and `//` writes one at the start.

**Deutsch und Englisch.** Timi is in English; choose German under ⋯ → Language. Each fragment is recognised as German or English, so spellcheck and hyphenation fit, and search finds Grüße when you type gruesse or grusse.

**Versions.** Every pause in your editing is kept as a version, so you can go back in time and restore a piece as it was.

**Private by design.** Timi has no server and no account. Everything you write is kept in your browser's local storage on your device and never leaves it, unless you copy a backup or export a file yourself.

## Install it

Open the site, then:

- **iPhone and iPad (Safari):** Share → Add to Home Screen.
- **Android (Chrome):** ⋮ → Install app.
- **Mac:** Safari → File → Add to Dock, or Chrome/Edge → Install Timi (icon in the address bar).
- **Windows:** Edge or Chrome → Install Timi (icon in the address bar).

It works offline once it has been opened.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # into dist/
```

Every push to `main` builds and publishes the site with GitHub Pages (see `.github/workflows/deploy.yml`). In the repository's Settings → Pages, set **Source** to **GitHub Actions** once.

## Made with

- [Liquid Glass](https://github.com/bilalgursen/liquid-glass) by Bilal Gürsen (MIT): the glass controls, menus, dialogs and toasts, drawn with WebGL2. Its files are copied unchanged into `src/components/liquid-glass/`, with its license and source commit.
- React, Vite, Tailwind CSS and Hugeicons.
