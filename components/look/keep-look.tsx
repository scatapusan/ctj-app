"use client"

import { useEffect } from "react"
import { currentChoice, followThePhone, keep, wear } from "@/lib/look"

const KEPT = "ctj-look-kept"

/** Once a visit, for whoever has chosen something: Safari forgets within a week what a page has set by itself. */
export function KeepLook() {
  useEffect(() => {
    const choice = currentChoice()
    wear(choice)
    // A link that asked for a look has done its work. Whoever shares this page doesn't choose for their friends.
    const address = new URL(window.location.href)
    if (address.searchParams.has("look")) {
      address.searchParams.delete("look")
      window.history.replaceState(window.history.state, "", address)
    }
    try {
      if ((choice.look !== "youth" || choice.mode !== "light") && !window.sessionStorage.getItem(KEPT)) {
        window.sessionStorage.setItem(KEPT, "1")
        keep(choice)
      }
    } catch {
      // A browser that keeps nothing. It has a week.
    }
    return followThePhone()
  }, [])
  return null
}
