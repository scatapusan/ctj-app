"use client"

import { useEffect, useState, useSyncExternalStore } from "react"

/** What catch-prompt.ts holds on to. */
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}
declare global {
  interface Window {
    askToInstall?: InstallPrompt | null
  }
}

function watch(changed: () => void) {
  window.addEventListener("askable", changed)
  return () => window.removeEventListener("askable", changed)
}

export interface Install {
  /** Null when this browser can't, and people have to find it in a menu. */
  ask: (() => Promise<void>) | null
  /** Said yes just now, to us or to the browser's own menu. */
  done: boolean
}

export function useInstall(): Install {
  const prompt = useSyncExternalStore(
    watch,
    () => window.askToInstall ?? null,
    () => null,
  )
  const [done, setDone] = useState(false)
  useEffect(() => {
    const installed = () => setDone(true)
    window.addEventListener("appinstalled", installed)
    return () => window.removeEventListener("appinstalled", installed)
  }, [])

  async function ask() {
    // It can only be asked once. If they say no, Chrome sends another one later.
    window.askToInstall = null
    window.dispatchEvent(new Event("askable"))
    await prompt!.prompt()
    if ((await prompt!.userChoice).outcome === "accepted") setDone(true)
  }
  return { ask: prompt && ask, done }
}
