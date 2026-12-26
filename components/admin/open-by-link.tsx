"use client"

import { useEffect } from "react"

/**
 * A link to a part of this page opens the section it's in. Newer browsers do
 * that by themselves. An older one would go nowhere, and look broken.
 */
export function OpenByLink() {
  useEffect(() => {
    const open = (hash: string) => {
      const target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))
      const section = target && target.closest("details")
      if (!section) return
      section.open = true
      target.scrollIntoView()
    }
    // Tapped, because tapping the same link twice doesn't change the address.
    const tapped = (event: MouseEvent) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
      if (link) open(link.hash)
    }
    open(window.location.hash)
    document.addEventListener("click", tapped)
    return () => document.removeEventListener("click", tapped)
  }, [])
  return null
}
