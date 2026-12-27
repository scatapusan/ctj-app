"use client"

import { heardBack } from "@/lib/signal"

/**
 * The page's side of public/sw.js, which keeps pages to read on this phone.
 *
 * Null where there can't be one: in Messenger's browser on an iPhone, in some
 * private windows, and while developing, when it would go on showing old code.
 */
let started: Promise<ServiceWorkerRegistration | null> | undefined

/** For the first answer, while a cheap phone is still busy with the page. */
const SLOW_PHONE_MS = 10_000

async function start(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null
  if (process.env.NODE_ENV !== "production") {
    // Nor may one from a real build go on at this same address: it would hand out its old files.
    for (const old of await navigator.serviceWorker.getRegistrations()) await old.unregister()
    return null
  }
  // It hears before we do that the network has gone quiet, on Wi-Fi with no internet behind it.
  navigator.serviceWorker.addEventListener("message", ({ data }) => typeof data?.answered === "boolean" && heardBack(data.answered))
  // The page itself goes first.
  if (document.readyState !== "complete") await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }))
  try {
    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
  } catch {
    // Without signal there may still be the one from last time.
    if (!navigator.serviceWorker.controller) return null
  }
  const { active } = await navigator.serviceWorker.ready
  if (active?.state === "activating") await new Promise((resolve) => active.addEventListener("statechange", resolve, { once: true }))
  // Switched off, it takes itself away again while it starts, or it's still there and doesn't answer.
  const registration = await navigator.serviceWorker.getRegistration()
  return registration && (await opensWithoutSignal("/offline", { waitMs: SLOW_PHONE_MS })) ? registration : null
}

export const worker = () => (started ??= start())

/** Whether anything can be kept here. Messenger's browser on an iPhone can't, and "off" is when we've switched it off ourselves. */
export async function canKeep(): Promise<"yes" | "no" | "off"> {
  if (!("serviceWorker" in navigator)) return "no"
  return (await worker()) ? "yes" : "off"
}

/** Only for pages on its list. It ignores any other. */
export async function keepOnPhone(path: string) {
  ;(await worker())?.active?.postMessage({ keep: path })
}

/** Whether a page opens now, from what's on this phone. A chapter may open in another Bible, unless it has to be `exactly` that one. */
export async function opensWithoutSignal(address: string, { waitMs = 1500, exactly = false } = {}): Promise<boolean> {
  const active = (await navigator.serviceWorker?.getRegistration())?.active
  if (!active) return false
  const { port1, port2 } = new MessageChannel()
  const answer = new Promise<boolean>((resolve) => {
    port1.onmessage = ({ data }) => resolve(data === true)
    setTimeout(() => resolve(false), waitMs)
  })
  active.postMessage({ has: address, ...(exactly && { exactly }) }, [port2])
  return answer.finally(() => port1.close())
}
