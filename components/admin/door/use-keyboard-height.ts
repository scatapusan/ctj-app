"use client"

import { useEffect, useState } from "react"

/**
 * How much of the page the phone's keyboard covers. It slides over things fixed
 * to the bottom, and the keyboard is up exactly when a leader is searching and
 * may need Undo.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const measure = () => {
      const covered = window.innerHeight - view.height - view.offsetTop
      // Less than this is the browser's own bars, or a page zoomed in a little.
      setHeight(view.scale < 1.1 && covered > 120 ? Math.round(covered) : 0)
    }
    measure()
    view.addEventListener("resize", measure)
    view.addEventListener("scroll", measure)
    return () => {
      view.removeEventListener("resize", measure)
      view.removeEventListener("scroll", measure)
    }
  }, [])

  return height
}
