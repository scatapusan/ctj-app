import { useSyncExternalStore } from "react"

/**
 * Whether anything gets through right now.
 *
 * A phone only knows that it's connected to something. The Wi-Fi in the hall can
 * be up with no internet behind it, so how the last request went counts too.
 */
let unanswered = false
const listeners = new Set<() => void>()

/** How a request went. api-client says so for each one. */
export function heardBack(answered: boolean) {
  if (unanswered === !answered) return
  unanswered = !answered
  listeners.forEach((listener) => listener())
}

export const noSignal = () => !navigator.onLine || unanswered

/** Slow signal takes seconds. For less than this, someone on a bad day would hear that there's none. */
const TOO_LONG_MS = 4000

/** Connected, but the last request got no answer. It may be back by now, so ask before saying no. */
export async function isBack(waitMs = TOO_LONG_MS): Promise<boolean> {
  if (!navigator.onLine) return false
  const answered = fetch("/icon-192.png", { method: "HEAD", cache: "no-store" }).then(
    () => true,
    () => false,
  )
  // Late is an answer too, and the next tap goes through.
  void answered.then((yes) => yes && heardBack(true))
  const back = await Promise.race([answered, new Promise<false>((resolve) => setTimeout(() => resolve(false), waitMs))])
  heardBack(back)
  return back
}

function watch(changed: () => void) {
  listeners.add(changed)
  window.addEventListener("online", changed)
  window.addEventListener("offline", changed)
  return () => {
    listeners.delete(changed)
    window.removeEventListener("online", changed)
    window.removeEventListener("offline", changed)
  }
}

/** Tells `listener` when something gets through again. Gives back how to stop. */
export function onAnswer(listener: () => void): () => void {
  return watch(() => !noSignal() && listener())
}

export const useNoSignal = () => useSyncExternalStore(watch, noSignal, () => false)
