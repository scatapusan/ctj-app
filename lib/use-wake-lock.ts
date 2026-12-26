"use client"

import { useEffect } from "react"

/** Keep the screen awake while `on`. Phones that can't just dim as usual. */
export function useWakeLock(on = true) {
  useEffect(() => {
    if (!on) return
    let lock: WakeLockSentinel | null = null
    let gone = false

    // The phone lets go of the lock whenever the page is hidden, so ask again.
    async function hold() {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request("screen")
        if (gone) void next.release()
        else lock = next
      } catch {
        // Not supported, or the battery is low.
      }
    }
    void hold()
    document.addEventListener("visibilitychange", hold)
    return () => {
      gone = true
      document.removeEventListener("visibilitychange", hold)
      void lock?.release().catch(() => {})
    }
  }, [on])
}
