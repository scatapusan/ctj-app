"use client"

/**
 * The page's side of public/sw.js, which keeps pages to read on this phone.
 *
 * Null where there can't be one: in Messenger's browser on an iPhone, in some
 * private windows, and while developing, when it would go on showing old code.
 */
let started: Promise<ServiceWorkerRegistration | null> | undefined

async function start(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null
  if (process.env.NODE_ENV !== "production") {
    // Nor may one from a real build go on at this same address: it would hand out its old files.
    for (const old of await navigator.serviceWorker.getRegistrations()) await old.unregister()
    return null
  }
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
  // Switched off, it takes itself away again while it starts.
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export const worker = () => (started ??= start())

/** Only for pages on its list. It ignores any other. */
export async function keepOnPhone(path: string) {
  ;(await worker())?.active?.postMessage({ keep: path })
}

/** Whether a page opens now, from what's on this phone. */
export async function opensWithoutSignal(address: string): Promise<boolean> {
  const active = (await navigator.serviceWorker?.getRegistration())?.active
  if (!active) return false
  const { port1, port2 } = new MessageChannel()
  const answer = new Promise<boolean>((resolve) => {
    port1.onmessage = ({ data }) => resolve(data === true)
    setTimeout(() => resolve(false), 1500)
  })
  active.postMessage({ has: address }, [port2])
  return answer.finally(() => port1.close())
}
