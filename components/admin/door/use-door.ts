"use client"

import { useEffect, useMemo, useSyncExternalStore } from "react"
import { useConsole } from "@/components/admin/console"
import { createDoor, leftoverEvents, NOTHING } from "@/components/admin/door/door-store"

const nothing = () => NOTHING
const never = () => () => {}

/**
 * The door list for one event, kept fresh while the page is showing. Every
 * event has its own list, so a slow reply for one can't turn up under another.
 *
 * `marking` is for the door itself: it also sends whatever is waiting on this
 * phone. The big screen only watches.
 */
export function useDoor(eventId: string | null, { refreshMs, marking = false }: { refreshMs: number; marking?: boolean }) {
  const { call } = useConsole()
  const door = useMemo(() => (eventId ? createDoor(eventId, call) : null), [eventId, call])
  const state = useSyncExternalStore(door?.subscribe ?? never, door?.get ?? nothing, nothing)

  useEffect(() => {
    if (!door || !eventId) return
    const catchUp = () => {
      if (document.visibilityState !== "visible") return
      void door.refresh()
      if (marking) void door.retryNow()
    }
    void door.refresh()
    if (marking) {
      void door.resume()
      for (const other of leftoverEvents(eventId)) {
        const old = createDoor(other, call)
        void old.resume().finally(old.pause)
      }
    }
    const timer = setInterval(() => document.visibilityState === "visible" && void door.refresh(), refreshMs)
    document.addEventListener("visibilitychange", catchUp)
    window.addEventListener("online", catchUp)
    return () => {
      door.pause()
      clearInterval(timer)
      document.removeEventListener("visibilitychange", catchUp)
      window.removeEventListener("online", catchUp)
    }
  }, [door, eventId, call, marking, refreshMs])

  return { door, state }
}
