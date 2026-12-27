import { vi } from "vitest"
import { createEvent, fireEvent, render } from "@testing-library/react"
import { ConsoleProvider } from "@/components/admin/console"
import type { Recap } from "@/lib/api-types"
import { type Answer, FakeDoor, today } from "./fake-door"

/**
 * A leader's page with a server behind it, for tests of the door and what's
 * around it. The test file mocks next/navigation; see `address` for how.
 */

export interface Sent {
  method: string
  url: string
  body: Record<string, unknown> | null
}

export const page = {
  doors: new Map<string, FakeDoor>(),
  sent: [] as Sent[],
  /** Answer one request differently. `null` for the usual answer, "no signal" for none at all. */
  instead: (() => null) as (request: Sent) => Answer | "no signal" | Promise<Answer> | null,
}

/** Start with these events. The first is the newest, as the server sends them. */
export function aServer(...doors: FakeDoor[]) {
  page.doors = new Map(doors.map((door) => [door.event.id, door]))
  page.sent = []
  page.instead = () => null
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request: Sent = {
        method: init?.method ?? "GET",
        url: String(input),
        body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
      }
      page.sent.push(request)
      const answer = (await page.instead(request)) ?? usual(request)
      if (answer === "no signal") throw new TypeError("Failed to fetch")
      return new Response(JSON.stringify(answer.json), { status: answer.status })
    }),
  )
}

function usual({ method, url, body }: Sent): Answer {
  if (url.startsWith("/api/admin/me")) return { status: 200, json: { authenticated: true } }
  if (url === "/api/now") return { status: 200, json: { now: Date.now() } }
  if (url === "/api/admin/events") return { status: 200, json: { today, now: Date.now(), events: [...page.doors.values()].map(({ event }) => event), hasDetails: true } }
  const about = url.match(/^\/api\/admin\/events\/([^/]+)\/(door|recap)$/)
  if (about) return closing(page.doors.get(about[1])!, about[2], body)
  const eventId = body?.eventId ?? new URL(url, "http://door.test").searchParams.get("eventId")
  // An undo only says which row. These tests have one door where that matters.
  const door = page.doors.get(eventId as string) ?? [...page.doors.values()][0]
  return door.answer(method, url, body)
}

function closing(door: FakeDoor, what: string, body: Sent["body"]): Answer {
  if (what === "door") {
    if (door.canSaveHeadcount) Object.assign(door.event, { headcount: body?.headcount, doorClosedAt: door.now(), doorClosedBy: "Bea" })
    return { status: 200, json: { ok: true, saved: door.canSaveHeadcount } }
  }
  const recap: Recap = {
    event: { ...door.event, attended: door.rows.size },
    youth: door.rows.size, ya: 0, kids: 0, noBirthday: 0, firstTimers: [], cameBack: [], birthdays: [], noGuardian: 0, next: null,
  }
  return { status: 200, json: recap }
}

export const sentTo = (method: string, url: RegExp) => page.sent.filter((one) => one.method === method && url.test(one.url))

export const asLeader = (children: React.ReactNode) =>
  render(<ConsoleProvider leader={{ memberId: "leader", email: "core@example.com", role: "core" }}>{children}</ConsoleProvider>)

/** The address bar, as Next reports it after history.replaceState. */
export function trackAddress() {
  const replace = window.History.prototype.replaceState
  vi.spyOn(window.history, "replaceState").mockImplementation((...args) => {
    replace.apply(window.history, args)
    window.dispatchEvent(new Event("address"))
  })
}

let clock = 0
/** A thumb on the glass, a second after the last tap unless told otherwise. */
export function tap(element: Element, { at = 0, after = 1000 }: { at?: number; after?: number } = {}) {
  const click = createEvent.click(element, { clientX: at, clientY: at, detail: 1 })
  Object.defineProperty(click, "timeStamp", { value: (clock += after) })
  fireEvent(element, click)
}
