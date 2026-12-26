"use client"

import { useEffect } from "react"

/** On paper nobody can tap a section to open it. So while the page is being printed, all of them are. */
export function OpenOnPaper() {
  useEffect(() => {
    let folded: HTMLDetailsElement[] = []
    const unfold = () => {
      folded = [...document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")]
      folded.forEach((section) => (section.open = true))
    }
    const foldAgain = () => folded.forEach((section) => (section.open = false))
    window.addEventListener("beforeprint", unfold)
    window.addEventListener("afterprint", foldAgain)
    return () => {
      window.removeEventListener("beforeprint", unfold)
      window.removeEventListener("afterprint", foldAgain)
    }
  }, [])
  return null
}
