"use client"

import { useRef } from "react"

const CAN_HAVE_IT = "a[href], button, input, select, textarea, summary, [tabindex]"

/** Safari doesn't move the cursor to a button that's tapped. So this is what was tapped last. */
let tapped: Element | null = null
if (typeof window !== "undefined") {
  window.addEventListener("click", ({ target }) => void (tapped = (target as Element).closest(CAN_HAVE_IT)), { capture: true })
}

/** From where the first sheet was opened. Another one can take its place, and goes back there too. */
let onThePage: HTMLElement[] = []

/** What has the cursor, and then what else could have it, the nearest first: in the same row, in the same list, on the same page. */
function placesFromHere(): HTMLElement[] {
  const { activeElement, body } = document
  const here = (activeElement === body ? tapped : activeElement) as HTMLElement | null
  if (!here) return (onThePage = [])
  const sheet = here.closest("[role=dialog], [role=alertdialog]")
  const area = sheet ?? here.closest("main") ?? body
  const all = [...area.querySelectorAll<HTMLElement>(CAN_HAVE_IT)]
  const at = all.indexOf(here)
  const nextOnesFirst = [...all.slice(at), ...all.slice(0, at).reverse()]
  const nearest = new Set([here])
  for (let around: Element | null = here; around && area.contains(around); around = around.parentElement) {
    for (const one of nextOnesFirst) if (around.contains(one)) nearest.add(one)
  }
  if (sheet) return [...nearest, ...onThePage]
  return (onThePage = [...nearest])
}

/**
 * For whatever covers the page: gives the cursor back when it closes. To what
 * opened it, or to the nearest thing that's still there. Left alone, it would
 * fall to the top of the page, and someone with a keyboard or a screen reader
 * would have to find their way down again. `instead` is for who knows better.
 */
export function useCursorBack(open: boolean): (instead?: HTMLElement | null) => void {
  const wasOpen = useRef(false)
  const places = useRef<HTMLElement[]>([])
  // Not in an effect. A box inside that takes the cursor by itself has it before any effect runs.
  if (open && !wasOpen.current && typeof document !== "undefined") places.current = placesFromHere()
  wasOpen.current = open

  return (instead) => {
    const lost = () => document.activeElement === document.body
    // Or something has it already: another sheet, or a heading that the page went to.
    if (lost()) instead?.focus()
    for (const place of [...places.current, document.querySelector("main")]) {
      // What's gone, hidden or switched off doesn't take it.
      if (lost()) place?.focus({ preventScroll: true })
    }
  }
}
