/**
 * What the tabs and windows of one browser tell each other: a laptop with the
 * big screen on the projector and the door list beside it, or a pass that's open
 * twice. Only the others hear it, never the one that says it.
 */
const KEYS = {
  /** The big screen has just closed everything else here. */
  closed: "ctj-big-screen",
  /** Somebody typed their PIN, and everything is open again. */
  opened: "ctj-console-open",
  /** Somebody signed in, maybe another leader. */
  signedIn: "ctj-signed-in",
  /** Somebody isn't there yet after all. */
  takenBack: "ctj-taken-back",
}
type News = keyof typeof KEYS

export function tellOtherTabs(news: News): void {
  try {
    window.localStorage.setItem(KEYS[news], String(Date.now()))
  } catch {
    // A browser that keeps nothing. Each tab asks for itself, then.
  }
}

/** When one of them last said so, for a page that slept through it. */
export function lastSaid(news: News): number {
  try {
    return Number(window.localStorage.getItem(KEYS[news])) || 0
  } catch {
    return 0
  }
}

/** Gives back how to stop listening. */
export function whenOtherTabsSay(news: News, then: () => void): () => void {
  const hear = ({ key, newValue }: StorageEvent) => {
    if (key === KEYS[news] && newValue) then()
  }
  window.addEventListener("storage", hear)
  return () => window.removeEventListener("storage", hear)
}
