// Asks the browser to keep Timi's storage, so the speeches aren't cleared to free space or,
// in Safari, after a week without a visit. Browsers decide themselves: Chrome and Edge grant it
// to installed or often used sites, Safari to apps on the Home Screen, Firefox asks once.
// So it is asked when you start writing (a moment that makes sense for Firefox's question),
// again on each start until it's granted, and when Timi is installed.

import { store } from './store'

export const kept = { granted: false }

async function ask() {
  const s = navigator.storage
  if (!s?.persist) return
  kept.granted = (await s.persisted().catch(() => false)) || (await s.persist().catch(() => false))
}

export function keepStorage() {
  if (!navigator.storage?.persisted) return
  void navigator.storage.persisted().then((yes) => {
    kept.granted = yes
    if (yes) return
    // Chrome and Safari never ask: try right away. Firefox would show its question, so wait for writing.
    const quiet = !/Firefox\//.test(navigator.userAgent)
    if (quiet) void ask()
    const v = store.version()
    const off = store.subscribe(() => {
      if (store.version() === v) return
      off()
      if (!kept.granted) void ask()
    })
  })
  addEventListener('appinstalled', () => void ask())
}
