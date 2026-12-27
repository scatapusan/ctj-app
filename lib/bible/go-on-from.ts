import { VERSIONS, type VersionId } from "@/lib/bible/versions"

/**
 * Somebody halfway down a chapter wants to read on in another Bible. The next
 * page may be one that Next brings, or without signal one that the browser
 * loads, so the verse waits in the tab's own storage.
 */
const WAITING = "ctj-go-on-from"
const verses = () => [...document.querySelectorAll<HTMLElement>("[data-verse]")]
/** Where its first line begins. A verse may start in the middle of one. */
const topOf = (verse: HTMLElement) => (verse.getClientRects()[0] ?? verse.getBoundingClientRect()).top
/** Half a line, for whatever the browser rounds. */
const NEARLY = 4

/**
 * Before going to `path`, with what a link marks in it. It's the last verse that
 * begins no lower than where a verse is put when somebody goes to one, so the
 * next switch finds the same one, however big the letters are. At the top of the
 * chapter there's nothing to find again.
 */
export function goOnFromHere(path: string) {
  const all = verses()
  const line = (all[0] ? parseFloat(getComputedStyle(all[0]).scrollMarginTop) || 0 : 0) + NEARLY
  const inSight = all.filter((verse) => topOf(verse) <= line).at(-1)
  try {
    if (inSight && window.scrollY > 0) window.sessionStorage.setItem(WAITING, `${path} ${inSight.dataset.verse}`)
    else window.sessionStorage.removeItem(WAITING)
  } catch {
    // Without storage they start at the top.
  }
}

/** Where they were, once. The other Bible may tell that verse together with the one before it. */
export function verseToGoOnFrom(): HTMLElement | null {
  try {
    const [path, verse] = (window.sessionStorage.getItem(WAITING) ?? "").split(" ")
    window.sessionStorage.removeItem(WAITING)
    return path === window.location.pathname + window.location.search ? (verses().filter((one) => Number(one.dataset.verse) <= Number(verse)).at(-1) ?? null) : null
  } catch {
    return null
  }
}

/** The chapter isn't here in the Bible they wanted, and it is at `address`, in another one. They go on at the same verse there, and the page says why. */
const INSTEAD_OF = "ctj-instead-of"
export function goInstead(address: string, wanted: VersionId): void {
  try {
    const [, verse] = (window.sessionStorage.getItem(WAITING) ?? "").split(" ")
    if (verse) window.sessionStorage.setItem(WAITING, `${address} ${verse}`)
    window.sessionStorage.setItem(INSTEAD_OF, wanted)
  } catch {
    // Without storage they start at the top, and see for themselves which one it is.
  }
  window.location.replace(address)
}

/** Which Bible this page is instead of, once. */
export function isInsteadOf(): VersionId | null {
  try {
    const wanted = window.sessionStorage.getItem(INSTEAD_OF)
    window.sessionStorage.removeItem(INSTEAD_OF)
    return VERSIONS.find(({ id }) => id === wanted)?.id ?? null
  } catch {
    return null
  }
}
