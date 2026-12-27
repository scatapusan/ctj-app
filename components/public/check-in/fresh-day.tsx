"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { manilaClock, manilaDay } from "@/lib/manila"

/**
 * A tab left open since yesterday still says "Tomorrow", with no way to check
 * in. This notices and asks for today's. Three tries, because a phone can have
 * the wrong date. `until` is when the doors open, for a page from before that.
 */
export function FreshDay({ day, until }: { day: string; until?: string | null }) {
  const router = useRouter()
  useEffect(() => {
    let tries = 0
    const check = () => {
      if (document.visibilityState !== "visible" || tries >= 3 || (manilaDay() === day && !(until && manilaClock() >= until))) return
      tries++
      router.refresh()
    }
    check()
    const timer = setInterval(check, 30_000)
    document.addEventListener("visibilitychange", check)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
    }
  }, [day, until, router])
  return null
}
