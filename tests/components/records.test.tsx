// @vitest-environment jsdom
import { Profiler } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))

// Next keeps useSearchParams in step with the History API. So does this.
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  const changed = "address-changed"
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history)
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args)
      window.dispatchEvent(new Event(changed))
    }
  }
  const subscribe = (notify: () => void) => {
    window.addEventListener(changed, notify)
    window.addEventListener("popstate", notify)
    return () => {
      window.removeEventListener(changed, notify)
      window.removeEventListener("popstate", notify)
    }
  }
  return {
    usePathname: () => "/admin/attendance",
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})

import { ConsoleProvider } from "@/components/admin/console"
import { Records } from "@/components/admin/records/records"

// An open sheet turns pointer events off for the page, and the question on top
// turns them back on with a Tailwind class. There is no CSS in here to see it.
const user = userEvent.setup({ pointerEventsCheck: 0 })

/**
 * What the ministry asked of this screen: nothing on file changes on a single
 * tap, nothing destructive sits in the list where a thumb could hit it, and
 * what it says about a person is true.
 */

const event = (id: string, name: string, day: string, mode: "retreat" | "checkin") => ({
  id,
  name,
  description: null,
  day,
  startTime: null,
  location: null,
  mode,
  visible: true,
  phase: "past",
  attended: 1,
  registered: 1,
  headcount: null,
  doorClosedAt: null,
  doorClosedBy: null,
  complete: false,
  studyId: null,
  passage: null,
})
const EVENTS = [
  event("night", "Worship Night", "2026-11-27", "checkin"),
  event("retreat", "CTJ Retreat 2026", "2026-08-30", "retreat"),
]

// Signed up on 15 August. Juan was never marked; Ana arrived on the 30th at 9 AM.
const JUAN = {
  id: "juan",
  member_name: "Juan Dela Cruz",
  email: "juan@example.com",
  checked_in_at: "2026-08-15T13:14:00Z",
  status: "registered",
  attended_at: null as string | null,
  category: "youth",
  is_core: false,
  has_baby_photo: true,
}
const ANA = {
  ...JUAN,
  id: "ana",
  member_name: "Ana Reyes",
  email: "ana@example.com",
  status: "attended",
  attended_at: "2026-08-30T01:00:00Z",
  category: "ya",
}
const LITO = { ...ANA, id: "lito", member_name: "Lito Ramos", category: null, has_baby_photo: false }

const PHOTO = "https://photos.example.com/signed/juan.jpg"
const JUANS_RECORD = {
  id: "juan",
  memberId: "m1",
  eventId: "retreat",
  eventName: "CTJ Retreat 2026",
  eventDate: "2026-08-30",
  name: "Juan Dela Cruz",
  firstName: "Juan",
  nickname: "JD",
  birthdate: "2010-09-05",
  age: 15,
  address: "12 Shoe Ave, Marikina",
  contactNumber: "09171234567",
  category: "youth",
  isCore: false,
  status: "registered",
  registeredAt: "2026-08-15T13:14:00Z",
  attendedAt: null,
  guardianName: "Maria Dela Cruz",
  guardianContact: "+63 918 123 4567",
  hasBabyPhoto: true,
  babyPhotoUrl: PHOTO,
}

let calls: { url: string; method: string; body: unknown }[] = []
/** Set to hold back the retreat's list until the test lets it go. */
let holdRetreat: Promise<void> | null = null

function stubFetch() {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      if (url.includes("/api/admin/me")) return json({ authenticated: true })
      if (url.includes("/api/admin/events")) return json({ today: "2026-12-25", events: EVENTS, hasDetails: true })
      if (method === "PATCH") return json({ ok: true, record: { id: "juan", category: "youth", is_core: true } })
      if (method === "DELETE") return json({ ok: true })
      if (url.includes("eventId=retreat")) {
        await holdRetreat
        return json({ records: [JUAN, ANA] })
      }
      if (url.includes("eventId=night")) return json({ records: [LITO] })
      if (url.endsWith("/api/admin/attendance/juan")) return json({ record: JUANS_RECORD })
      return json({ error: "Not in this test" }, 404)
    }),
  )
}

function open(role: "admin" | "core" = "admin") {
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "leader@example.com", role }}>
      <Records />
    </ConsoleProvider>,
  )
}

/** One event with one person on its list, in place of the usual two. */
function only(event: (typeof EVENTS)[number], record: typeof JUAN) {
  const reply = (body: unknown) => new Response(JSON.stringify(body))
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("/api/admin/events")) return reply({ today: "2026-12-25", events: [event], hasDetails: true })
    if (url.includes("eventId=")) return reply({ records: [record] })
    if (url.includes("/attendance/")) return reply({ record: { ...JUANS_RECORD, eventId: event.id, status: record.status, registeredAt: record.checked_in_at } })
    return reply({ authenticated: true })
  })
  window.history.replaceState(null, "", `/admin/attendance?event=${event.id}`)
}

/** Each person is in the page twice, as a phone row and a table row. This is the phone one. */
const rowOf = async (name: string) => (await screen.findAllByRole("button", { name: new RegExp(name) }))[0]

async function openJuan(role?: "admin" | "core") {
  open(role)
  await user.click(await rowOf("Juan Dela Cruz"))
  await screen.findByText("12 Shoe Ave, Marikina")
  return screen.getByRole("dialog", { name: "Juan Dela Cruz" })
}

const writes = () => calls.filter((call) => call.method !== "GET")

beforeEach(() => {
  calls = []
  holdRetreat = null
  window.history.replaceState(null, "", "/admin/attendance?event=retreat")
  stubFetch()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("changing a category", () => {
  it("asks first, naming the person and the new label, and saves nothing while it asks", async () => {
    const record = await openJuan()
    await user.click(within(record).getByRole("button", { name: "Core" }))
    expect(await screen.findByRole("alertdialog")).toHaveAccessibleName("Change Juan Dela Cruz to Core?")
    expect(writes()).toEqual([])
  })

  it("saves nothing when the answer is no, and Escape leaves the record open", async () => {
    const record = await openJuan()
    await user.click(within(record).getByRole("button", { name: "Core" }))
    await user.click(await screen.findByRole("button", { name: "Keep it" }))
    await user.click(within(record).getByRole("button", { name: "YA" }))
    await screen.findByRole("alertdialog")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(record).toBeInTheDocument()
    expect(writes()).toEqual([])
  })

  it("saves once the answer is yes, here and in the list", async () => {
    const record = await openJuan()
    await user.click(within(record).getByRole("button", { name: "Core" }))
    await user.click(await screen.findByRole("button", { name: "Change to Core" }))
    await waitFor(() => expect(within(record).getByRole("button", { name: "Core" })).toHaveAttribute("aria-pressed", "true"))
    expect(writes()).toEqual([{ url: "/api/admin/attendance", method: "PATCH", body: { id: "juan", category: "core" } }])
    await user.click(within(record).getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(within(await rowOf("Juan Dela Cruz")).getByText("Core")).toBeInTheDocument()
  })
})

describe("cancelling a sign-up", () => {
  it("can't be done from the list, even by an admin", async () => {
    open("admin")
    await rowOf("Juan Dela Cruz")
    expect(screen.queryByRole("button", { name: /cancel|delete|remove|take/i })).toBeNull()
    expect(screen.queryByRole("combobox")).toBeNull()
    // The same admin does have it inside the record, so the check above means something.
    await user.click(await rowOf("Juan Dela Cruz"))
    expect(await screen.findByRole("button", { name: "Cancel this sign-up" })).toBeInTheDocument()
  })

  it("isn't offered to a core leader at all", async () => {
    await openJuan("core")
    expect(screen.queryByRole("button", { name: "Cancel this sign-up" })).toBeNull()
  })

  it("asks first, says the photo goes too, and deletes only after a yes", async () => {
    await openJuan("admin")
    await user.click(screen.getByRole("button", { name: "Cancel this sign-up" }))
    const question = await screen.findByRole("alertdialog")
    expect(question).toHaveAccessibleName("Cancel Juan Dela Cruz's sign-up?")
    expect(question).toHaveTextContent("baby photo")
    await user.click(within(question).getByRole("button", { name: "Keep it" }))
    expect(writes()).toEqual([])

    await user.click(screen.getByRole("button", { name: "Cancel this sign-up" }))
    await user.click(await screen.findByRole("button", { name: "Cancel the sign-up" }))
    await waitFor(() => expect(screen.queryAllByText("Juan Dela Cruz")).toEqual([]))
    expect(writes()).toEqual([{ url: "/api/admin/attendance?id=juan", method: "DELETE", body: undefined }])
  })
})

describe("which event it opens on", () => {
  it.each([
    ["2026-09-10", "retreat", "the retreat, in the weeks after it"],
    ["2026-12-25", "night", "the latest event, the rest of the year"],
  ])("on %s it's %s: %s", async (day, expected) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T04:00:00Z`) })
    window.history.replaceState(null, "", "/admin/attendance")
    open()
    await rowOf(expected === "retreat" ? "Juan Dela Cruz" : "Lito Ramos")
  })
})

describe("what the list says", () => {
  it("never shows when someone signed up as when they arrived", async () => {
    open()
    const juan = await rowOf("Juan Dela Cruz")
    expect(juan).toHaveTextContent("Signed up Aug 15")
    expect(juan).not.toHaveTextContent(/Arrived|9:14/)
    expect(await rowOf("Ana Reyes")).toHaveTextContent("Arrived 9:00 AM")

    const cells = within(screen.getByRole("row", { name: /Juan Dela Cruz/ })).getAllByRole("cell")
    const headings = screen.getAllByRole("columnheader").map((heading) => heading.textContent)
    // The name is the row's heading, so the cells start one column later.
    expect(cells[headings.indexOf("Signed up on") - 1]).toHaveTextContent("Aug 15")
    expect(cells[headings.indexOf("Arrived at") - 1]).toHaveTextContent("Not marked")
  })

  it("has no retreat wording for an ordinary event", async () => {
    window.history.replaceState(null, "", "/admin/attendance?event=night")
    open()
    await rowOf("Lito Ramos")
    expect(screen.queryByRole("columnheader", { name: /Group|Photo/ })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Download files" }))
    expect(screen.queryByText("Baby photos")).toBeNull()
  })

  it("ignores a late reply for an event we have moved away from", async () => {
    let release = () => {}
    holdRetreat = new Promise((resolve) => (release = resolve))
    open()
    await waitFor(() => expect(calls.some((call) => call.url.includes("eventId=retreat"))).toBe(true))
    await user.click(screen.getByRole("button", { name: /CTJ Retreat 2026/ }))
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Worship Night/ }))
    await rowOf("Lito Ramos")
    release()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryAllByText("Juan Dela Cruz")).toEqual([])
    expect(screen.queryAllByText("Lito Ramos").length).toBeGreaterThan(0)
  })

  it("says it couldn't load, never that nobody signed up", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("/api/admin/events")
          ? new Response(JSON.stringify({ today: "2026-12-25", events: EVENTS, hasDetails: true }))
          : new Response(JSON.stringify({ error: "Failed to load attendance." }), { status: 500 }),
      ),
    )
    open()
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load attendance.")
    expect(screen.queryByText(/nobody/i)).toBeNull()
  })
})

describe("the baby photo", () => {
  it("isn't asked for until someone opens the record", async () => {
    open()
    await rowOf("Juan Dela Cruz")
    expect(document.querySelector("img")).toBeNull()
    expect(calls.some((call) => call.url.includes("/attendance/juan"))).toBe(false)

    await user.click(await rowOf("Juan Dela Cruz"))
    expect(await screen.findByAltText("Juan Dela Cruz as a child")).toHaveAttribute("src", PHOTO)
  })
})

describe("going through the records one by one", () => {
  it("never has the last person's answers when it's the next one's turn, not even for a moment", async () => {
    // What the sheet said after every single change, however short it was there.
    const seen: string[] = []
    render(
      <Profiler id="records" onRender={() => seen.push(document.querySelector("[role=dialog]")?.textContent ?? "")}>
        <ConsoleProvider leader={{ memberId: "me", email: "leader@example.com", role: "admin" }}>
          <Records />
        </ConsoleProvider>
      </Profiler>,
    )
    await user.click(await rowOf("Juan Dela Cruz"))
    await screen.findByText("12 Shoe Ave, Marikina")
    expect(seen.at(-1)).toContain("2 of 2")
    await user.click(screen.getByRole("button", { name: "Previous" }))
    await screen.findByRole("dialog", { name: "Ana Reyes" })

    const anasTurn = seen.filter((text) => text.includes("1 of 2"))
    expect(anasTurn.length).toBeGreaterThan(0)
    for (const text of anasTurn) {
      expect(text).toMatch(/^Ana Reyes/)
      expect(text).not.toMatch(/Juan|12 Shoe Ave|0917|0918/)
    }
  })

  it("says whose record it is now, to someone who can't see the title change", async () => {
    await openJuan()
    const place = () => screen.getByText(/of 2$/).closest("[aria-live=polite]")
    expect(place()).toHaveTextContent("Juan Dela Cruz, 2 of 2")
    await user.click(screen.getByRole("button", { name: "Previous" }))
    await waitFor(() => expect(place()).toHaveTextContent("Ana Reyes, 1 of 2"))
  })

  it("puts the cursor back on the list after a search that found nobody", async () => {
    open()
    await rowOf("Juan Dela Cruz")
    await user.type(screen.getByRole("searchbox"), "zzzz")
    await user.click(await screen.findByRole("button", { name: "Show everyone" }))
    expect(screen.getByRole("region", { name: "CTJ Retreat 2026" })).toHaveFocus()
    expect(await rowOf("Juan Dela Cruz")).toBeInTheDocument()
  })
})

describe("someone who said they're coming in January", () => {
  it("isn't shown as coming on the day they said so", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T04:00:00Z") })
    const january = { ...event("january", "New Year Fellowship", "2027-01-25", "checkin"), phase: "upcoming" }
    only(january, { ...JUAN, checked_in_at: "2026-12-25T02:00:00Z" })
    open()
    const row = await rowOf("Juan Dela Cruz")
    expect(row).toHaveTextContent("Told us Dec 25")
    expect(screen.getByRole("columnheader", { name: "Told us on" })).toBeInTheDocument()
    await user.click(row)
    expect(await screen.findByText("Told us on Dec 25")).toBeInTheDocument()
  })
})

describe("a room that was counted", () => {
  it("is as many as came, here as everywhere else", async () => {
    only({ ...EVENTS[0], headcount: 30 } as never, ANA)
    open()
    expect(await screen.findByRole("heading", { name: "30 came, 1 of them on the list." })).toBeInTheDocument()
  })
})
