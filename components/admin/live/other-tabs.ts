"use client"

import { useEffect } from "react"

/**
 * Once the big screen is open, everything else in that browser asks for a PIN.
 * A tab that was open already has its people on it, and would go on showing
 * them. So it's told, and loads itself again.
 */
const KEY = "ctj-big-screen"

export function tellTheOtherTabs() {
  try {
    window.localStorage.setItem(KEY, String(Date.now()))
  } catch {
    // A browser that keeps nothing. They can still be closed by hand.
  }
}

export function useCloseWithTheScreen() {
  useEffect(() => {
    // Only the other tabs hear this, never the one that said it.
    const told = ({ key, newValue }: StorageEvent) => {
      if (key === KEY && newValue && window.location.pathname !== "/admin/live") window.location.reload()
    }
    window.addEventListener("storage", told)
    return () => window.removeEventListener("storage", told)
  }, [])
}
