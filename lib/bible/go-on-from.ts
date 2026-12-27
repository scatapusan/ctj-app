/**
 * Somebody halfway down a chapter wants to read on in another Bible. The next
 * page may be one that Next brings, or without signal one that the browser
 * loads, so the verse waits in the tab's own storage.
 */
const WAITING = "ctj-go-on-from"
/** The bar with the chapter's name lies over the first lines. A verse begins a little under it, so by here its first line is over. */
const underTheBar = () => (document.querySelector<HTMLElement>("[data-top-bar]")?.offsetHeight ?? 0) + 64
const verses = () => [...document.querySelectorAll<HTMLElement>("[data-verse]")]

/** Before going to `path`. At the top of the chapter there's nothing to find again. */
export function goOnFromHere(path: string) {
  const from = underTheBar()
  const inSight = window.scrollY < from ? undefined : verses().find((verse) => verse.getBoundingClientRect().bottom > from)
  try {
    if (inSight) window.sessionStorage.setItem(WAITING, `${path} ${inSight.dataset.verse}`)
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
    return path === window.location.pathname ? (verses().filter((one) => Number(one.dataset.verse) <= Number(verse)).at(-1) ?? null) : null
  } catch {
    return null
  }
}
