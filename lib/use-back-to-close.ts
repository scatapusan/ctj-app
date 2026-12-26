"use client"

import { useEffect, useRef } from "react"

/** Chrome's way of hearing Android's Back button for something that isn't a page. Not in TypeScript's own list yet. */
interface CloseWatcher extends EventTarget {
  destroy(): void
}

declare global {
  interface Window {
    CloseWatcher?: new () => CloseWatcher
  }
}

/**
 * Back closes what's open instead of leaving the page behind it. A leader who
 * opened someone's name at the door and pressed Back used to lose the list.
 *
 * `canClose` false keeps it open: something in it would be lost. Browsers
 * without this (iPhones have no Back button) simply carry on as they were.
 */
export function useBackToClose(open: boolean, { canClose, onClose }: { canClose: boolean; onClose: () => void }) {
  const latest = useRef({ canClose, onClose })
  useEffect(() => {
    latest.current = { canClose, onClose }
  })

  useEffect(() => {
    if (!open || !window.CloseWatcher) return
    let watcher: CloseWatcher
    const watch = () => {
      watcher = new window.CloseWatcher!()
      watcher.addEventListener("cancel", (event) => {
        if (!latest.current.canClose) event.preventDefault()
      })
      watcher.addEventListener("close", () => {
        if (latest.current.canClose) latest.current.onClose()
        // It may stay open: something would be lost, or it asks first. Then the next press counts too.
        watch()
      })
    }
    watch()
    return () => watcher.destroy()
  }, [open])
}
