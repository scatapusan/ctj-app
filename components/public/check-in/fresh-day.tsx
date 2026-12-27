"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { api } from "@/lib/api-client"
import { manilaDay } from "@/lib/manila"

const LOOK_MS = 30_000
/** Whatever else goes on, the server isn't asked more often than this. Some of them pay for every megabyte. */
const PAUSE_MS = 25_000
/** After this long without a touch, what's in a box isn't being typed anymore. */
const LEFT_MS = 10 * 60_000

/** They have something half typed, or a question open. */
const isInTheMiddle = () =>
  document.querySelector('[role="dialog"]') !== null ||
  [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")].some(({ type, value }) => type !== "checkbox" && type !== "radio" && value !== "")

/**
 * A tab left open since yesterday still says "Tomorrow", with no way to check
 * in. This notices, and asks for today's. `until` is when something else is on,
 * or the doors open.
 *
 * `now` is what the server's clock said when it made the page. Many phones are
 * some minutes off, so it goes by that, and before it asks for the page it asks
 * the server for the time. Without an answer there's no signal, and the page
 * stays as it is: an old one still says when and where, and an error doesn't.
 */
export function FreshDay({ day, now, until }: { day: string; now: number; until?: number | null }) {
  const router = useRouter()
  /** How far this phone's clock is behind the server's, when it last asked, and how often it only had a doubt. It's all kept when a new page comes. */
  const clock = useRef({ behind: 0, asked: -Infinity, doubts: 0 })
  useEffect(() => {
    clock.current.behind = now - Date.now()
  }, [now])

  useEffect(() => {
    let here = true
    let touched = Date.now()
    const touch = () => void (touched = Date.now())
    const isBusy = () => isInTheMiddle() && Date.now() - touched < LEFT_MS
    const isOld = (at: number) => manilaDay(at) !== day || Boolean(until && at >= until)
    async function look() {
      const it = clock.current
      if (document.visibilityState !== "visible" || performance.now() - it.asked < PAUSE_MS || isBusy()) return
      // The browser may have kept the page from yesterday, and `now` with it. The phone's own clock knows, if it isn't the one that's wrong.
      const doubt = !isOld(Date.now() + it.behind)
      if (doubt && (it.doubts >= 3 || !isOld(Date.now()))) return
      if (doubt) it.doubts++
      it.asked = performance.now()
      const at = await api<{ now: number }>("/api/now").then(
        ({ now }) => now,
        () => null,
      )
      if (at === null || !here) return
      it.behind = at - Date.now()
      if (!isOld(at)) return
      // When its own request fails, Next opens the address anew, and without signal that's the browser's error page.
      const isThere = await fetch(window.location.href, { method: "HEAD", cache: "no-store" }).then(
        ({ ok }) => ok,
        () => false,
      )
      // On slow signal all of this takes seconds, and they may have begun to type.
      if (isThere && here && !isBusy()) router.refresh()
    }
    void look()
    const inView = () => void look()
    const timer = setInterval(inView, LOOK_MS)
    document.addEventListener("visibilitychange", inView)
    const touches = ["pointerdown", "keydown", "input"] as const
    for (const name of touches) window.addEventListener(name, touch, { passive: true })
    return () => {
      here = false
      clearInterval(timer)
      document.removeEventListener("visibilitychange", inView)
      for (const name of touches) window.removeEventListener(name, touch)
    }
  }, [day, until, router])
  return null
}
