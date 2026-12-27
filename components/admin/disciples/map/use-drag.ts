"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { DisciplePerson } from "@/lib/api-types"

/** A finger rests this long before it picks someone up. Sooner, and nobody could scroll past them. */
const HOLD_MS = 320
/** A mouse picks up as soon as it's clear that it isn't a click. */
const PULL_PX = 6
/** A resting finger still moves a little. */
const STILL_PX = 10
/** Letting go before this far puts them back. What they could land on comes up under a finger that hasn't moved. */
const AWAY_PX = 24
/** A touch this soon after the page last moved only stops it. */
const ROLLING_MS = 120
/** Near the top or the bottom of the window, the page moves along. */
const EDGE_PX = 90

export interface Dragged {
  person: DisciplePerson
  /** Whoever is under it: the id in a data-give-to. */
  over: string | null
  touch: boolean
  /** Where it was picked up. */
  from: Point
}
interface Point {
  x: number
  y: number
}

/** Where an element says who gets the person that's dropped on it. */
export const giveTo = (memberId: string) => ({ "data-give-to": memberId })
const whoIsAt = ({ x, y }: Point) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-give-to]")?.dataset.giveTo ?? null

/** Half of the card at its widest, and a little room beside it. */
const HALF_PX = 75 + 8

/** Under the mouse, or a little above the finger so it doesn't hide them. Never over the edge: the name on it may be all that tells two people apart. */
export function heldAt({ x, y }: Point, touch: boolean): string {
  const inside = Math.min(Math.max(x, HALF_PX), window.innerWidth - HALF_PX)
  return `translate(${inside}px, ${y}px) translate(-50%, ${touch ? "-112%" : "-50%"})`
}

/**
 * Picking someone up and putting them down with somebody else: hold and move with
 * a finger, or just pull with a mouse. A tap stays a tap, and Escape puts them
 * back. Whatever can be done this way can be done with buttons too.
 */
export function useDrag(onDrop: (person: DisciplePerson, onto: string) => void) {
  const [dragged, setDragged] = useState<Dragged | null>(null)
  /** Whoever is held, on the page. It's moved here and not by drawing everything again: that's too slow for a finger. */
  const held = useRef<HTMLDivElement>(null)
  const drop = useRef(onDrop)
  useEffect(() => {
    drop.current = onDrop
  })
  /** Ends whatever is going on, without dropping anyone. */
  const stop = useRef(() => {})
  const lastScroll = useRef(-Infinity)
  useEffect(() => {
    // Safari only lets a page hold still for a finger if something was listening before the finger came down.
    const listening = () => {}
    const scrolled = () => (lastScroll.current = performance.now())
    window.addEventListener("touchmove", listening, { passive: false })
    window.addEventListener("scroll", scrolled, { passive: true, capture: true })
    return () => {
      window.removeEventListener("touchmove", listening)
      window.removeEventListener("scroll", scrolled, { capture: true })
      stop.current()
    }
  }, [])
  /** The click that comes after letting go isn't a tap on whoever is there. */
  const justDropped = useRef(false)

  const pickUp = useCallback((person: DisciplePerson, down: React.PointerEvent, onTap: () => void) => {
    if (down.button !== 0 || !down.isPrimary) return
    stop.current()
    justDropped.current = false
    const touch = down.pointerType !== "mouse"
    if (touch && performance.now() - lastScroll.current < ROLLING_MS) return
    const from = { x: down.clientX, y: down.clientY }
    let at = from
    let holding = false
    let away = false
    let frame = 0

    const over = () => (away ? whoIsAt(at) : null)
    function show() {
      if (held.current) held.current.style.transform = heldAt(at, touch)
      const now = over()
      setDragged((before) => (before && before.over !== now ? { ...before, over: now } : before))
    }
    function begin() {
      holding = true
      navigator.vibrate?.(12)
      setDragged({ person, over: null, touch, from: at })
      frame = requestAnimationFrame(follow)
    }
    /** The page moves along near its edges, and so does a tray that's taller than its place. */
    function follow() {
      const tray = document.querySelector<HTMLElement>("[data-tray]")
      const box = tray?.getBoundingClientRect()
      if (box && at.y > box.top) {
        const by = at.y > box.bottom - EDGE_PX / 2 ? 5 : at.y < box.top + EDGE_PX / 2 ? -5 : 0
        if (by !== 0) tray!.scrollTop += by
      } else {
        const by = at.y < EDGE_PX ? -10 : at.y > window.innerHeight - EDGE_PX ? 10 : 0
        if (by !== 0) window.scrollBy(0, by)
      }
      // Whoever is under a finger that rests can still change.
      show()
      frame = requestAnimationFrame(follow)
    }
    const hold = touch ? setTimeout(begin, HOLD_MS) : undefined

    function move(event: PointerEvent) {
      if (event.pointerId !== down.pointerId) return
      // The button was let go outside the window, or over something that kept it to itself.
      if (!touch && event.buttons === 0) return end()
      at = { x: event.clientX, y: event.clientY }
      const far = Math.hypot(at.x - from.x, at.y - from.y)
      away ||= holding && far > AWAY_PX
      if (holding) show()
      else if (!touch && far > PULL_PX) begin()
      // They're scrolling.
      else if (touch && far > STILL_PX) end()
    }
    function up(event: PointerEvent) {
      if (event.pointerId !== down.pointerId) return
      at = { x: event.clientX, y: event.clientY }
      const onto = holding ? over() : null
      // Holding them and letting go is a slow tap.
      const tap = holding && touch && !away
      justDropped.current = holding
      setTimeout(() => (justDropped.current = false), 50)
      end()
      if (onto) drop.current(person, onto)
      else if (tap) onTap()
    }
    /** While someone is held, the finger moves them and not the page. */
    const stay = (event: TouchEvent) => holding && event.cancelable && event.preventDefault()
    const escape = (event: KeyboardEvent) => event.key === "Escape" && end()
    const noMenu = (event: Event) => event.preventDefault()
    /** Some phones never say that a finger has left, after a call or a notification. Whatever comes next lets go. */
    const another = (event: PointerEvent) => event.pointerId !== down.pointerId && event.isPrimary && end()

    function end() {
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", end)
      window.removeEventListener("keydown", escape)
      window.removeEventListener("pointerdown", another, true)
      window.removeEventListener("blur", end)
      document.removeEventListener("visibilitychange", end)
      window.removeEventListener("contextmenu", noMenu)
      document.removeEventListener("touchmove", stay)
      stop.current = () => {}
      setDragged(null)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", end)
    window.addEventListener("keydown", escape)
    window.addEventListener("pointerdown", another, true)
    window.addEventListener("blur", end)
    document.addEventListener("visibilitychange", end)
    // Holding a finger on a photo brings up the phone's own menu.
    if (touch) window.addEventListener("contextmenu", noMenu)
    document.addEventListener("touchmove", stay, { passive: false })
    stop.current = end
  }, [])

  /** For whoever can be picked up. */
  const handles = (person: DisciplePerson, onTap: () => void) => ({
    onPointerDown: (event: React.PointerEvent) => pickUp(person, event, onTap),
    onClick: () => !justDropped.current && onTap(),
  })
  return { dragged, held, handles }
}
