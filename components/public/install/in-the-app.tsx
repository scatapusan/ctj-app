"use client"

import { useEffect } from "react"
import { isApple, isInstalled, whichPhone } from "@/components/public/install/this-phone"
import { choose, LOOKS } from "@/lib/look"

declare global {
  interface Window {
    /** Chrome's way of saying that the app was opened again while it was open. */
    launchQueue?: { setConsumer: (consumer: (launch: { targetURL?: string }) => void) => void }
  }
}

/** On every page: the few things that only matter to an installed app. */
export function InTheApp() {
  useEffect(() => {
    const started = performance.now()
    window.launchQueue?.setConsumer(({ targetURL }) => {
      // The launch that opened this very page.
      if (!targetURL || performance.now() - started < 1000) return
      const { pathname, search, searchParams } = new URL(targetURL)
      // The icon brings back whatever they were doing. A shortcut, or a link from a chat, goes somewhere.
      if (pathname !== "/") return window.location.assign(pathname + search)
      // The link in the young adults' chat goes to the front page too, but it's only about how the app looks.
      const asked = LOOKS.find(({ look }) => look === searchParams.get("look"))
      if (asked) choose({ look: asked.look })
    })
  }, [])

  useEffect(() => {
    if (isInstalled() || !isApple(whichPhone(navigator.userAgent, navigator.maxTouchPoints))) return
    // An iPhone shows this while the app starts, instead of a white flash. It only
    // takes one that's exactly as big as its screen, and only fetches it when the
    // app is put on the home screen.
    const { width, height } = window.screen
    const link = document.createElement("link")
    link.rel = "apple-touch-startup-image"
    link.media = "(orientation: portrait)"
    link.href = `/install/launch?w=${width * window.devicePixelRatio}&h=${height * window.devicePixelRatio}`
    document.head.append(link)
    return () => link.remove()
  }, [])
  return null
}
