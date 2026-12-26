"use client"

import { useEffect, useMemo, useSyncExternalStore } from "react"
import { useConsole } from "@/components/admin/console"
import { doorFor } from "@/components/admin/door/door-store"

/**
 * The door list for one event, kept fresh while the page is showing. Every
 * event has its own list, so a slow reply for one can't turn up under another.
 *
 * `marking` is for the door itself: it also sends whatever is waiting on this
 * phone. The big screen only watches.
 */
export function useDoor(eventId: string, { refreshMs, marking = false }: { refreshMs: number; marking?: boolean }) {
  const { call } = useConsole()
  const door = useMemo(() => doorFor(eventId, call), [eventId, call])
  const state = useSyncExternalStore(door.subscribe, door.get, door.get)

  useEffect(() => {
    const catchUp = () => {
      if (document.visibilityState !== "visible") return
      void door.refresh()
      if (marking) void door.sendWaiting()
    }
    void door.refresh({ full: true })
    if (marking) door.open()
    const timer = setInterval(() => document.visibilityState === "visible" && void door.refresh(), refreshMs)
    document.addEventListener("visibilitychange", catchUp)
    window.addEventListener("online", catchUp)
    return () => {
      door.close()
      clearInterval(timer)
      document.removeEventListener("visibilitychange", catchUp)
      window.removeEventListener("online", catchUp)
    }
  }, [door, marking, refreshMs])

  return { door, state }
}
