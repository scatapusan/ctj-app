import { useSyncExternalStore } from "react"
import { vi } from "vitest"

/**
 * Stands in for next/navigation. Next keeps useSearchParams in step with the
 * History API, and screens open and close their sheets by it, so this does too.
 *
 *   vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
 */
const CHANGED = "address-changed"
for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method].bind(window.history)
  window.history[method] = (...args: Parameters<History["pushState"]>) => {
    original(...args)
    window.dispatchEvent(new Event(CHANGED))
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(CHANGED, notify)
  window.addEventListener("popstate", notify)
  return () => {
    window.removeEventListener(CHANGED, notify)
    window.removeEventListener("popstate", notify)
  }
}

export const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }

export const navigation = {
  useRouter: () => router,
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
}
