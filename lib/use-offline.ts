import { useSyncExternalStore } from "react"

function watch(changed: () => void) {
  window.addEventListener("online", changed)
  window.addEventListener("offline", changed)
  return () => {
    window.removeEventListener("online", changed)
    window.removeEventListener("offline", changed)
  }
}

/** Whether the phone itself says it has no signal. A hall with bad Wi-Fi doesn't count: that may still get through. */
export const useOffline = () =>
  useSyncExternalStore(
    watch,
    () => !navigator.onLine,
    () => false,
  )
