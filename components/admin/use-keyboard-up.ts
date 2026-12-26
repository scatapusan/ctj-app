"use client"

import { useEffect, useState } from "react"

/** More than the browser's own bars, which come and go as people scroll. */
const A_KEYBOARD_PX = 120

/**
 * Whether the phone's keyboard is up. Most phones slide it over the page.
 * Androids that stopped at Chrome 107, and the browsers inside some apps,
 * squeeze the page instead. Either way there is less to see than there was.
 */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false)

  useEffect(() => {
    const view = window.visualViewport
    // On a laptop, a window that got shorter is only a window that got shorter.
    if (!view || !window.matchMedia("(pointer: coarse)").matches) return
    let width = 0
    let tallest = 0
    const measure = () => {
      if (window.innerWidth !== width) tallest = 0
      width = window.innerWidth
      tallest = Math.max(tallest, window.innerHeight)
      // Times the scale, because zooming in also shows less of the page.
      setUp(tallest - view.height * view.scale > A_KEYBOARD_PX)
    }
    measure()
    view.addEventListener("resize", measure)
    return () => view.removeEventListener("resize", measure)
  }, [])

  return up
}
