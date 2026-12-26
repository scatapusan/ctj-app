"use client"

import { toast } from "@/lib/toast"

/**
 * Around a page to read. Without signal, a link swaps it for the browser's own
 * "no internet" page, and the words someone was reading are gone. So the page
 * stays, and says why.
 */
export function StayWithoutSignal({ children }: { children: React.ReactNode }) {
  function stay(event: React.MouseEvent) {
    // A picture that's already here can still be saved.
    if (navigator.onLine || !(event.target as Element).closest("a[href]:not([download])")) return
    event.preventDefault()
    toast.info("No signal", { description: "You can keep reading here. Other pages open when it's back." })
  }
  return (
    <div className="contents" onClickCapture={stay}>
      {children}
    </div>
  )
}
