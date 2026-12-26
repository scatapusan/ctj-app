"use client"

import { useEffect, useSyncExternalStore } from "react"

/**
 * Whether a sheet or a question covers the page. Messages show up at the bottom
 * of the screen, and that is where a sheet keeps its buttons, so while one is
 * open they move to the top (see components/ui/toaster.tsx). The door counts as
 * one: its Undo is down there.
 */
let open = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
function change(by: number) {
  open += by
  listeners.forEach((listener) => listener())
}

export function useCoversThePage(covers: boolean) {
  useEffect(() => {
    if (!covers) return
    change(1)
    return () => change(-1)
  }, [covers])
}

export const usePageCovered = () =>
  useSyncExternalStore(
    subscribe,
    () => open > 0,
    () => false,
  )
