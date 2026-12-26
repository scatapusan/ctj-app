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

export const useNoSignal = () => useSyncExternalStore(watch, noSignal, () => false)
