"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useInstall } from "@/components/public/install/prompt"
import { isInstalled, whichPhone } from "@/components/public/install/this-phone"
import { OurIcon } from "@/components/public/install/our-icon"
import { Button } from "@/components/ui/button"
import { manilaDay } from "@/lib/manila"

const FIRST_DAY = "ctj-first-day"

/** On another day than today. The app is for people who come back. */
function hasBeenHere(today: string): boolean {
  try {
    const first = window.localStorage.getItem(FIRST_DAY)
    if (!first) window.localStorage.setItem(FIRST_DAY, today)
    return first !== null && first !== today
  } catch {
    return false
  }
}

/** Remembered by the server, because an iPhone's browser forgets the rest after a week. */
const dontAskAgain = () => void fetch("/install/not-now", { method: "POST", keepalive: true }).catch(() => {})

/**
 * Offers the app, at the end of the front page, where it can't push anything
 * away from under a thumb.
 */
export function InstallCard({
  remembered,
  busy,
}: {
  /** This phone has checked somebody in. */
  remembered: boolean
  /** There's an event, and people came here to check in. */
  busy: boolean
}) {
  const [asking, setAsking] = useState(false)
  const { ask, done } = useInstall()
  useEffect(() => {
    const cameBack = hasBeenHere(manilaDay()) || remembered
    // Seen from inside the app, so its browser needn't offer it anymore.
    if (isInstalled()) dontAskAgain()
    else setAsking(cameBack && !busy && whichPhone(navigator.userAgent, navigator.maxTouchPoints) !== "laptop")
  }, [remembered, busy])
  useEffect(() => {
    if (done) dontAskAgain()
  }, [done])

  if (!asking) return null
  function close() {
    dontAskAgain()
    setAsking(false)
  }
  return (
    <section aria-labelledby="install" className="mt-10 rounded-2xl border-2 border-dashed border-foreground px-4 pb-4 pt-3.5 lg:hidden">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 40 40" className="size-14 shrink-0" aria-hidden="true">
          <OurIcon x={0} y={0} size={40} />
        </svg>
        <div>
          <h2 id="install" className="title-md">
            {done ? "It's on its way" : "Put CTJ on your phone"}
          </h2>
          <p role="status" className="mt-0.5 text-[0.9375rem] leading-snug text-muted-foreground">
            {done ? "Look for it on your home screen in a minute." : "It opens with one tap, and you can keep the whole Bible on it."}
          </p>
        </div>
      </div>
      {!done && (
        <div className="mt-3.5 grid grid-cols-two gap-3">
          {ask ? (
            <Button onClick={() => void ask()}>Add it</Button>
          ) : (
            <Button asChild onClick={dontAskAgain}>
              <Link href="/install" prefetch={false}>
                Show me how
              </Link>
            </Button>
          )}
          <Button variant="outline" onClick={close}>
            Not now
          </Button>
        </div>
      )}
    </section>
  )
}
