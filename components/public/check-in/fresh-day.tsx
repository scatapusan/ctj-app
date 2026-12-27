"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { api } from "@/lib/api-client"
import { manilaDay } from "@/lib/manila"
import { saidOn } from "@/lib/said-here"

const LOOK_MS = 30_000
/** Whatever else goes on, the server isn't asked more often than this. Some of them pay for every megabyte. */
const PAUSE_MS = 25_000
/** After this long without a touch, what's in a box isn't being typed anymore. */
const LEFT_MS = 10 * 60_000

/** When this tab last loaded the page again. What it got is as new as it gets, so it doesn't ask again right away, whatever this phone's clock says. */
const LOADED = "ctj-loaded-again"
function justLoaded(): boolean {
  try {
    return Math.abs(Date.now() - Number(window.sessionStorage.getItem(LOADED))) < PAUSE_MS
  } catch {
    return false
  }
}
function loadAgain() {
  try {
    window.sessionStorage.setItem(LOADED, String(Date.now()))
  } catch {
    // Without storage it only asks once more.
  }
  window.location.reload()
}

/** Whether a page that was made on that `day` is out of date. `until` is when something else is on, or the doors open. */
export const isFromBefore = ({ day, until }: { day: string; until?: number | null }, at: number) => manilaDay(at) !== day || Boolean(until && at >= until)

/** Somebody has just scrolled, or put their thumb down. */
const QUIET_MS = 4_000
/** What they tapped may have a page on its way, and on weak signal that takes a while. */
const GOING_SOMEWHERE_MS = 20_000

/** A box to tick, or the words beside it. */
const isABox = (tapped: Element) => (tapped.closest("label")?.control ?? tapped.closest('[role="checkbox"]'))?.getAttribute("role") === "checkbox"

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
 *
 * It never takes the page away from under a finger. With "I'm coming" said on it
 * (`page`, lib/said-here.ts), it only asks Next for a new one, which leaves that
 * as it is: on a phone that remembers nobody, their pass is only there. `hold` is
 * for as long as somebody's own pass or question is on the screen.
 */
export function FreshDay({ day, now, until, page, hold = false }: { day: string; now: number; until?: number | null; page?: string; hold?: boolean }) {
  const router = useRouter()
  /** How far this phone's clock is behind the server's, when it last asked, and how often it only had a doubt. */
  const clock = useRef({ behind: 0, asked: -Infinity, doubts: 0 })
  useEffect(() => {
    clock.current.behind = now - Date.now()
  }, [now])
  const holds = useRef(hold)
  useEffect(() => {
    holds.current = hold
  }, [hold])

  useEffect(() => {
    let here = true
    let touched = Date.now()
    let waitFor = 0
    let isLoading = false
    /** Who of the family is here. Some boxes are ticked from the start, so only their own thumb says that they're at it. */
    let hasTicked = false
    const touch = ({ target }: Event) => {
      touched = Date.now()
      hasTicked ||= target instanceof Element && isABox(target)
      waitFor = target instanceof Element && target.closest("a, button") ? GOING_SOMEWHERE_MS : QUIET_MS
      // Its new page isn't there yet, and theirs comes first.
      if (isLoading) window.stop()
      isLoading = false
    }
    const isBusy = () => holds.current || ((hasTicked || isInTheMiddle()) && Date.now() - touched < LEFT_MS)
    async function getTheNewOne() {
      if (!here || isBusy()) return
      const more = waitFor - (Date.now() - touched)
      if (more > 0) return void setTimeout(getTheNewOne, more)
      // Without signal the browser would only have its own error page, also for router.refresh(): Next loads all of the page when that fails.
      const isThere = await fetch(window.location.href, { method: "HEAD", cache: "no-store" }).then(
        ({ ok }) => ok,
        () => false,
      )
      if (!isThere || !here) return
      // On slow signal that takes seconds, and they may have begun to type.
      if (isBusy() || Date.now() - touched < waitFor) return getTheNewOne()
      if (saidOn(page) !== undefined) return router.refresh()
      isLoading = true
      // Not router.refresh(), if it can be helped: now and then React doesn't draw what that brings (app/attend/page.tsx).
      loadAgain()
    }
    const isOld = (at: number) => isFromBefore({ day, until }, at)
    async function look() {
      const it = clock.current
      if (document.visibilityState !== "visible" || performance.now() - it.asked < PAUSE_MS || justLoaded() || isBusy()) return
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
      if (isOld(at)) await getTheNewOne()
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
  }, [day, until, page, router])
  return null
}
