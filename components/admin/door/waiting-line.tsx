"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { useConsole } from "@/components/admin/console"
import { doorFor } from "@/components/admin/door/door-store"
import { eventsWithTaps, useLeftOnPhone, waitingWords } from "@/components/admin/door/on-this-phone"

const EVERY_MS = 30_000

/**
 * Send the taps an earlier door left on this phone. They used to wait until
 * somebody opened that very door again, which could be next month.
 */
export function useSendLeftovers() {
  const { call } = useConsole()
  const page = usePathname()

  useEffect(() => {
    const send = () => {
      if (document.visibilityState !== "visible") return
      eventsWithTaps().forEach((eventId) => void doorFor(eventId, call).sendWaiting())
    }
    send()
    const timer = setInterval(send, EVERY_MS)
    document.addEventListener("visibilitychange", send)
    window.addEventListener("online", send)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", send)
      window.removeEventListener("online", send)
    }
    // `page`: opening one is a good moment to try.
  }, [call, page])
}

/** What's still on this phone, for every page but the door, which has its own way of saying it. */
export function WaitingLine() {
  const left = useLeftOnPhone()
  const words = waitingWords(left)
  return (
    <div role="status">
      {words && (
        <p className="appear-late scrolls-when-short fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30 border-t-2 border-dashed border-foreground bg-secondary px-4 py-2 text-center text-sm font-bold leading-snug lg:bottom-0 lg:left-60 print:hidden">
          {words} waiting on this phone. {left.marks + left.undos === 1 ? "It goes by itself" : "They go by themselves"} when there&apos;s signal.
        </p>
      )}
    </div>
  )
}
