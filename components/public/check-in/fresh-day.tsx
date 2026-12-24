"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { manilaDay } from "@/lib/manila"

/**
 * A tab left open since yesterday still says "Bukas na", with no way to check
 * in. This notices and asks for today's. Three tries, because a phone can have
 * the wrong date.
 */
export function FreshDay({ day }: { day: string }) {
  const router = useRouter()
  useEffect(() => {
    let tries = 0
    const check = () => {
      if (document.visibilityState !== "visible" || tries >= 3 || manilaDay() === day) return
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
  }, [day, router])
  return null
}
