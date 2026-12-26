"use client"

import { useEffect } from "react"
import { useReady } from "@/components/public/check-in/use-ready"

/**
 * In the page as it was sent, and gone once the code for that part of it runs.
 * It has to sit inside whatever Suspense or loading screen the page's content is
 * in: the frame around that can be awake while the content's own files never
 * arrived. The last one to go takes the bar in lost-files.tsx with it.
 */
export function StillLoading() {
  const ready = useReady()
  useEffect(() => {
    const bar = document.getElementById("lost-files")
    if (ready && bar && !document.querySelector("[data-still-loading]")) bar.hidden = true
  }, [ready])
  return ready ? null : <span data-still-loading="" hidden />
}
