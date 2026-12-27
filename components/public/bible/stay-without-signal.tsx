"use client"

import { useEffect, useRef } from "react"
import { opensWithoutSignal } from "@/components/public/offline/worker"
import { isBack, noSignal } from "@/lib/signal"
import { toast } from "@/lib/toast"

/** How long a page may take before we look whether it's the signal. */
const LONGER_MS = 4000
/** How long someone waits after a tap before tapping again. */
const HEARD_MS = 1000

/** Links whose page never came. Next goes on waiting for that same answer when they're tapped again, so from then on the browser loads them. */
const stuck = new Set<string>()

/**
 * The frame around every public page. Without signal, a tap opens what's on this phone.
 * Anything else would only take away the words someone was reading, so the page
 * stays, and says why.
 */
export function StayWithoutSignal({ className, children }: { className?: string; children: React.ReactNode }) {
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const last = useRef({ href: "", at: 0 })
  // The next page is here, so there was signal.
  useEffect(() => () => clearTimeout(waiting.current), [])

  const stay = () => toast.info("No signal", { description: "You can stay on this page. That one opens when it's back." })

  async function tapped(event: React.MouseEvent) {
    // Not for a picture that's already here, or a link that only opens something on this page.
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]:not([download]):not([aria-haspopup]):not([data-opens-here])")
    // In a tab of its own, it leaves this page alone.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    // Calling someone works without internet.
    if (!link || !link.protocol.startsWith("http")) return
    const { origin, pathname, search } = window.location
    const ours = link.origin === origin
    // So does one that always does that.
    if (ours && (link.target || (link.pathname === pathname && link.search === search))) return

    if (!noSignal() && ours) {
      const { href, at } = last.current
      // They've waited, and we're still here.
      if (href === link.href && Date.now() - at > LONGER_MS) stuck.add(href)
      last.current = { href: link.href, at: Date.now() }
      if (stuck.has(link.href)) {
        event.preventDefault()
        return window.location.assign(link.href)
      }
      // Connected, as far as we know. On Wi-Fi with no internet behind it, a tap would just do nothing, for minutes.
      clearTimeout(waiting.current)
      waiting.current = setTimeout(async () => {
        if (await isBack()) return
        stuck.add(link.href)
        stay()
      }, LONGER_MS)
    }
    if (!noSignal()) return
    event.preventDefault()
    // Whoever picks another Bible for this chapter doesn't want to land on this one again.
    const exactly = link.hasAttribute("data-only-this")
    if (ours && (await opensWithoutSignal(link.pathname + link.search, { exactly }))) window.location.assign(link.href)
    else {
      const looking = setTimeout(() => toast.info("Looking for signal"), HEARD_MS)
      const back = await isBack()
      clearTimeout(looking)
      if (!back) stay()
      else if (ours) window.location.assign(link.href)
      else link.click()
    }
  }
  return (
    <div className={className} onClickCapture={tapped}>
      {children}
    </div>
  )
}
