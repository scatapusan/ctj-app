"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { keepOnPhone } from "@/components/public/offline/worker"

const FRONT_PAGE_MS = 8000

/**
 * On every page, so that whatever someone reads opens again without signal.
 * public/sw.js decides what that is.
 *
 * Not while they check in: forty phones share the signal in that hall. Whoever
 * came for that leaves the front page after a few seconds, so there it waits.
 */
export function KeepPages() {
  const path = usePathname()
  useEffect(() => {
    if (/^\/(attend|retreat)\b/.test(path)) return
    const timer = setTimeout(() => void keepOnPhone(path), path === "/" ? FRONT_PAGE_MS : 0)
    return () => clearTimeout(timer)
  }, [path])
  return null
}
