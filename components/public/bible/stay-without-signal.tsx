"use client"

import { opensWithoutSignal } from "@/components/public/offline/worker"
import { isBack, noSignal } from "@/lib/signal"
import { toast } from "@/lib/toast"

/**
 * The frame around every public page. Without signal, a tap opens what's on this phone.
 * Anything else would only take away the words someone was reading, so the page
 * stays, and says why.
 */
export function StayWithoutSignal({ className, children }: { className?: string; children: React.ReactNode }) {
  async function tapped(event: React.MouseEvent) {
    if (!noSignal()) return
    // Not for a picture that's already here, or a link that only opens something on this page.
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]:not([download]):not([aria-haspopup])")
    // Calling someone works without internet.
    if (!link || !link.protocol.startsWith("http")) return
    const { origin, pathname, search } = window.location
    const ours = link.origin === origin
    // One that opens in a tab of its own leaves this page alone.
    if (ours && (link.target || (link.pathname === pathname && link.search === search))) return

    event.preventDefault()
    if (ours && (await opensWithoutSignal(link.pathname + link.search))) window.location.assign(link.href)
    else if (await isBack()) link.click()
    else toast.info("No signal", { description: "You can stay on this page. That one opens when it's back." })
  }
  return (
    <div className={className} onClickCapture={tapped}>
      {children}
    </div>
  )
}
