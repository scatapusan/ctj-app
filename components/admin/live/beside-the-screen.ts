"use client"

import { useEffect } from "react"
import { api } from "@/lib/api-client"
import { sinceLastTouch } from "@/lib/last-touch"
import { tellOtherTabs, whenOtherTabsSay } from "@/lib/other-tabs"

/**
 * The big screen and the rest of the console can be open side by side: two tabs,
 * or the laptop's own screen beside the projector.
 */
const ALONE_MS = 5 * 60_000
const LOOK_MS = 30_000

/** From now on this browser opens nothing but the big screen, until somebody types a PIN. Throws when that didn't work. */
export async function closeTheRest(): Promise<void> {
  await api("/api/admin/screen", { method: "POST" })
  tellOtherTabs("closed")
}

/** For every page of the console: it has people on it still, so it loads itself again. */
export function useClosesWithTheRest() {
  useEffect(
    () =>
      whenOtherTabsSay("closed", () => {
        if (window.location.pathname !== "/admin/live") window.location.reload()
      }),
    [],
  )
}

/**
 * For the big screen. Somebody can type their PIN beside it, to look up a
 * parent's number, and go back to the door. So whenever it comes into view, and
 * once nobody has touched the console for a while, it closes the rest again.
 */
export function useKeepsTheRestClosed() {
  useEffect(() => {
    let looking = false
    async function look(inView: boolean) {
      if (looking || document.visibilityState !== "visible") return
      if (!inView && sinceLastTouch() < ALONE_MS) return
      looking = true
      try {
        const { screen } = await api<{ screen?: boolean }>("/api/admin/me?look")
        if (screen === false) await closeTheRest()
        // Closed already. But a leader's own My page may have been opened beside it since.
        else if (inView && screen) tellOtherTabs("closed")
      } catch {
        // No signal. Then nothing else opens either, and it looks again soon.
      } finally {
        looking = false
      }
    }
    const inView = () => void look(true)
    inView()
    const timer = setInterval(() => void look(false), LOOK_MS)
    document.addEventListener("visibilitychange", inView)
    window.addEventListener("pageshow", inView)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", inView)
      window.removeEventListener("pageshow", inView)
    }
  }, [])
}
