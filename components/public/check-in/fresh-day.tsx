"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { manilaDay } from "@/lib/manila"

/** Something they're in the middle of. It waits until they're done. */
const isTyping = () =>
  document.querySelector('[role="dialog"]') !== null ||
  [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")].some(({ type, value }) => type !== "checkbox" && type !== "radio" && value !== "")

/**
 * A tab left open since yesterday still says "Tomorrow", with no way to check
 * in. This notices and asks for today's. `until` is when something else is on, or
 * the doors open.
 *
 * `now` is what the server's clock said when it made the page. Many phones are
 * some minutes off, and one that's fast would ask too early, get the same page
 * again, and give up. The phone's own clock gets three tries as well, for a page
 * that the browser had kept.
 */
export function FreshDay({ day, now, until }: { day: string; now: number; until?: number | null }) {
  const router = useRouter()
  useEffect(() => {
    const behind = now - Date.now()
    const isOld = (at: number) => manilaDay(at) !== day || Boolean(until && at >= until)
    let tries = 0
    const check = () => {
      if (document.visibilityState !== "visible" || isTyping()) return
      const byServer = isOld(Date.now() + behind)
      if (!byServer && (tries >= 3 || !isOld(Date.now()))) return
      if (!byServer) tries++
      router.refresh()
    }
    check()
    const timer = setInterval(check, 30_000)
    document.addEventListener("visibilitychange", check)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
    }
  }, [day, now, until, router])
  return null
}
