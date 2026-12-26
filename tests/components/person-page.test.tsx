// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { PersonDetail } from "@/lib/api-types"

type Said = { description?: string; action?: { label: string; onClick: () => void } }
const said = vi.hoisted(() => [] as ({ kind: string; message: string } & Said)[])
vi.mock("@/lib/toast", () => {
  const note = (kind: string) => (message: string, options?: Said) =>
    void said.push({ kind, message, description: options?.description, action: options?.action })
  return { toast: { success: note("success"), error: note("error"), info: note("info"), warning: note("warning") } }
})
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }))
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/members/x",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
}))

import { ConsoleProvider, type Leader } from "@/components/admin/console"
import { recordAsCsv } from "@/components/admin/people/export-record"
import { PersonPage } from "@/components/admin/people/person-page"
import type { Proof } from "@/lib/sign-in-code"

function person(id: string, first: string, last: string, over: Partial<PersonDetail> = {}, member: Partial<PersonDetail["member"]> = {}): PersonDetail {
  return {
    member: {
      id, email: `${first.toLowerCase()}@example.com`, first_name: first, middle_name: null, last_name: last,
      birthdate: "2000-01-01", contact_number: "09175550001", facebook_link: null, address: "1 Sampaguita St.",
      photo_url: null, photo_path: null, discipler_name: null, disciples: null, prospect_disciples: null,
      lifeline_leader: null, lifeline_co_leaders: null, lifeline_members: null, ministry_involvements: null,
      is_youth_ya_core: false, is_admin: false, completed_reach: false, completed_fresh_start: false,
      completed_freedom_day: false, completed_grand_day: false, baptized_in_water: false, nickname: null, gender: null,
      marital_status: null, spouse_name: null, children_names: null, father_name: null, mother_name: null,
      emergency_contact_name: null, emergency_contact_number: null, occupation: null, date_joined_ctjcc: null,
      spiritual_birthday: null, member_group: null, is_guest: false, privacy_consent_at: null, invited_by: null,
      created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
      ...member,
    },
    group: "ya", age: 26, minor: false, signUpGuardian: null, steps: 1, kind: "steady", attendance: [], year: [], pinUnset: false, followUps: [], talks: [], discipling: null, sheet: false,
    ...over,
  }
}

const ALICE = person("alice", "Alice", "Santos", {
  attendance: [
    { attendanceId: "a1", eventId: "e1", eventName: "ALICE FELLOWSHIP", day: "2026-06-01", state: "attended", at: "2026-06-01T07:00:00Z" },
    { attendanceId: "a2", eventId: "e2", eventName: "ALICE RETREAT", day: "2026-09-01", state: "registered", at: "2026-08-01T07:00:00Z" },
  ],
})
const BOB = person("bob", "Bob", "Reyes")
const KYLA = person(
  "kyla", "Kyla", "Evangelista",
  { age: 15, group: "youth", minor: true },
  { birthdate: "2011-11-30", contact_number: "09175550470", emergency_contact_name: "Mrs. Evangelista", emergency_contact_number: "09185550610" },
)

const ADMIN: Leader = { memberId: "me", email: "admin@example.com", role: "admin" }
const CORE: Leader = { memberId: "me", email: "core@example.com", role: "core" }

let people: Record<string, PersonDetail>
/** Requests that hang until the test lets them go. */
let held: Record<string, Promise<void>>
let changes: { url: string; method: string; body: Record<string, unknown> | null }[]
let answer: (method: string, body: Record<string, unknown> | null) => { status: number; body: unknown }
let saved: Blob | null

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

beforeEach(() => {
  people = { alice: ALICE, bob: BOB, kyla: KYLA }
  held = {}
  changes = []
  saved = null
  said.length = 0
  router.replace.mockClear()
  answer = () => ({ status: 200, body: { ok: true } })
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (url === "/api/admin/me") return json({ authenticated: true })
    if (method !== "GET") {
      const body = init?.body ? JSON.parse(String(init.body)) : null
      changes.push({ url, method, body })
      const reply = answer(method, body)
      return json(reply.body, reply.status)
    }
    const id = url.split("/").pop()!
    await held[id]
    return people[id] ? json(people[id]) : json({ error: "That person is no longer on file." }, 404)
  }))
  // jsdom has no downloads: catch what would have been saved.
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    saved = blob as Blob
    return "blob:record"
  }
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const page = (id: string, leader: Leader, proof?: Proof) => (
  <ConsoleProvider leader={leader} proof={proof}>
    <PersonPage key={id} id={id} />
  </ConsoleProvider>
)
async function open(id: string, leader: Leader = ADMIN, proof?: Proof) {
  const view = render(page(id, leader, proof))
  await screen.findByRole("heading", { name: "Details" })
  return view
}
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }))

/**
 * One person's record once carried another's history: the page kept the last
 * person's events while the next one loaded, and Export saved whatever was there.
 */
describe("exporting a record", () => {
  it("has only the person on screen, even right after someone else", async () => {
    let release = () => {}
    held.bob = new Promise((resolve) => (release = resolve))
    const view = await open("alice")
    view.rerender(page("bob", ADMIN))

    // Bob is still loading: nothing of Alice's is left, and there is nothing to export.
    expect(screen.queryByText("ALICE FELLOWSHIP")).toBeNull()
    expect(screen.queryByRole("button", { name: "Export their record" })).toBeNull()

    release()
    await screen.findByRole("heading", { name: "Details" })
    await tap("Export their record")
    const file = await saved!.text()
    expect(file).toContain("bob@example.com")
    expect(file).not.toMatch(/alice/i)
  })

  it("ignores a reply for someone we've since left", async () => {
    let release = () => {}
    held.alice = new Promise((resolve) => (release = resolve))
    const view = render(page("alice", ADMIN))
    view.rerender(page("bob", ADMIN))
    await screen.findByRole("heading", { name: "Details" })
    release()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bob Reyes")
    expect(screen.queryByText("ALICE FELLOWSHIP")).toBeNull()
  })

  it("keeps a sign-up apart from what they came to", () => {
    const lines = recordAsCsv(ALICE, "2026-12-25").split("\r\n")
    expect(lines).toContain('"Came to","ALICE FELLOWSHIP","Jun 1, 2026"')
    expect(lines).toContain('"Signed up, not marked as here","ALICE RETREAT","Sep 1, 2026"')
  })

  it("doesn't say they accepted the privacy notice when nobody has asked them", () => {
    const asked = person("x", "Totoy", "Bagong", {}, { privacy_consent_at: "2026-11-27T07:00:00Z" })
    expect(recordAsCsv(asked)).toContain('"Privacy notice accepted","Nov 27, 2026"')
    const typedInByALeader = person("x", "Totoy", "Bagong", {}, { is_guest: true, privacy_consent_at: null, created_at: "2026-12-25T07:00:00Z" })
    expect(recordAsCsv(typedInByALeader)).toContain('"Privacy notice accepted","Not asked yet"')
  })

  it("has when leaders talked with them, and says that nothing else was kept", () => {
    const talks = [
      { id: "t1", day: "2026-12-22", how: "called" as const, by: { memberId: "x", name: "Andrea Villanueva" } },
      { id: "t2", day: "2026-12-02", how: "talked" as const, by: null },
    ]
    const csv = recordAsCsv(person("a", "Bea", "Santiago", { talks }), "2026-12-26")
    expect(csv).toContain('"Talked","Andrea Villanueva called","Dec 22, 2026"')
    expect(csv).toContain('"Talked","With a leader","Dec 2, 2026"')
  })

  it("tells a parent in words what leaders did, not in the names of buttons", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T04:00:00Z") })
    const at = "2026-12-24T03:18:00Z"
    const actions = ["claimed", "messaged", "replied", "coming", "not_now", "moved", "wrong_number"] as const
    const file = recordAsCsv({ ...KYLA, followUps: actions.map((action) => ({ action, by: "Paolo", at })) })
    expect(file).toContain('"Paolo said they\'ll reach out","Dec 24, 11:18 AM"')
    expect(file).toContain('"Paolo noted that they\'d rather not be messaged for now"')
    expect(file).not.toMatch(/claimed|not.now"|wrong.number"/)
  })

  it("never has a PIN in it, even if one were sent", () => {
    const leaked = { ...ALICE, pin: "908172", member: { ...ALICE.member, pin: "908172" } }
    const file = recordAsCsv(leaked)
    expect(file).not.toContain("908172")
    expect(file).not.toMatch(/\bpin\b/i)
  })

  it("can't run as a formula in a spreadsheet", () => {
    const file = recordAsCsv(person("x", "=HYPERLINK(1)", '+1"2', {}, { address: "@SUM(A1)", occupation: "-2" }))
    for (const cell of [`"'=HYPERLINK(1)"`, `"'+1""2"`, `"'@SUM(A1)"`, `"'-2"`]) expect(file).toContain(cell)
  })
})

describe("a new PIN", () => {
  beforeEach(() => {
    answer = (_, body) => ({ status: 200, body: { ok: true, ...(body?.action === "resetPin" ? { pin: "482913" } : {}) } })
  })
  async function resetPin() {
    await open("bob")
    await tap("Reset PIN")
    await tap("Make a new PIN")
    return screen.findByText("482913")
  }

  it("stays up through a tap outside, Escape and the phone's Back button", async () => {
    await resetPin()
    const sheet = screen.getByRole("dialog")
    expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull()

    await userEvent.keyboard("{Escape}")
    await userEvent.setup({ pointerEventsCheck: 0 }).click(sheet.previousElementSibling ?? document.body)
    window.dispatchEvent(new PopStateEvent("popstate"))
    expect(screen.getByText("482913")).toBeInTheDocument()
  })

  it("is gone for good once it is put away", async () => {
    await resetPin()
    await tap("I have it, close this")
    await waitFor(() => expect(screen.queryByText("482913")).toBeNull())
    expect(document.body.innerHTML).not.toContain("482913")
  })
})

describe("admin actions", () => {
  it.each([
    ["Give core access", "Give core access", { action: "toggleCore", value: true }],
    ["Give admin access", "Give admin access", { action: "toggleAdmin", value: true }],
    ["Reset PIN", "Make a new PIN", { action: "resetPin" }],
    ["Delete Bob Reyes", "Delete Bob for good", null],
  ])("%s does nothing until it is confirmed", async (button, yes, body) => {
    await open("bob")
    await tap(button)
    const question = await screen.findByRole("alertdialog")
    expect(question).toHaveAccessibleName(/Bob Reyes/)
    await userEvent.click(within(question).getByRole("button", { name: /^(Cancel|Keep them)$/ }))
    expect(changes).toEqual([])

    await tap(button)
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: yes }))
    await waitFor(() => expect(changes).toHaveLength(1))
    expect(changes[0]).toEqual({ url: "/api/admin/members/bob", method: body ? "PATCH" : "DELETE", body })
  })

  it("says that their old PIN is over when they become a leader, and not when they lead already", async () => {
    await open("bob")
    await tap("Give core access")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/a new PIN\. You'll see it once.+The PIN they had for their own page stops working\./)
    cleanup()
    people.bob = person("bob", "Bob", "Reyes", {}, { is_youth_ya_core: true })
    await open("bob")
    await tap("Give admin access")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/and the PIN they have\./)
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent(/stops working/)
  })

  it("shows a PIN to give them when they become a leader while no code would reach them, and says so", async () => {
    answer = () => ({ status: 200, body: { ok: true, pin: "482913" } })
    await open("bob", ADMIN, { codes: true, hasPin: true, mayChoosePin: false })
    await tap("Give core access")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("They sign in with a code we send to bob@example.com.")
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Give core access" }))
    expect(await screen.findByRole("dialog", { name: "Bob's new PIN" })).toHaveTextContent(/482913.*Our emails aren't going out right now/)
    expect(screen.queryByText(/we'll send you a code/)).toBeNull()
  })

  it("says plainly when the person is under 18", async () => {
    await open("kyla")
    await tap("Give core access")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Kyla is 15, under 18.")
  })

  it("tells the truth about someone who is both", async () => {
    people.bob = person("bob", "Bob", "Reyes", {}, { is_admin: true, is_youth_ya_core: true })
    await open("bob")
    await tap("Remove admin access")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("They stay signed in as a core leader.")
  })

  it("aren't there for a core leader, who is told who to go to instead", async () => {
    await open("bob", CORE)
    expect(screen.queryByRole("heading", { name: "Admin only" })).toBeNull()
    expect(screen.queryByRole("button", { name: /access|Reset PIN|Delete/ })).toBeNull()
    expect(screen.getByText(/Forgot their PIN, or changed their email\?/).parentElement).toHaveTextContent("An admin can fix that.")
  })
})

describe("correcting a number", () => {
  const save = () => tap("Save changes")

  it("points out a digit too few or too many, before it's needed on a bad day", async () => {
    await open("kyla", CORE)
    await tap("Edit parent or guardian")
    const box = screen.getByLabelText("Cellphone number")
    await userEvent.clear(box)
    await userEvent.type(box, "0917 11 234 567")
    await save()
    expect(screen.getByText(/That has 12 digits/)).toBeInTheDocument()
    expect(box).toHaveFocus()
    expect(changes).toEqual([])
  })

  it("doesn't let an old bad one stop something else from being fixed", async () => {
    people.kyla = { ...KYLA, member: { ...KYLA.member, emergency_contact_number: "0918 444 555" } }
    await open("kyla", CORE)
    await tap("Edit parent or guardian")
    await userEvent.type(screen.getByLabelText("Name"), " Lorna")
    await save()
    await waitFor(() => expect(changes).toHaveLength(1))
    expect(changes[0].body).toEqual({ action: "updateDetails", fields: { emergency_contact_name: "Mrs. Evangelista Lorna" } })
  })
})

describe("deleting someone who is in the Google Sheet too", () => {
  async function deleteBob(sheet: "removed" | "left") {
    people.bob = { ...BOB, sheet: true }
    answer = () => ({ status: 200, body: { ok: true, sheet } })
    await open("bob")
    await tap("Delete Bob Reyes")
    expect(screen.getByRole("alertdialog")).toHaveTextContent("their rows in the Google Sheet, and anything typed beside them")
    await tap("Delete Bob for good")
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/members"))
    return said[0]
  }

  it("says that they're gone from there as well", async () => {
    expect(await deleteBob("removed")).toMatchObject({ kind: "success", message: "Bob Reyes is deleted", description: "From the Google Sheet too." })
  })

  it("says plainly when the sheet couldn't be reached, and what to do", async () => {
    const message = await deleteBob("left")
    expect(message).toMatchObject({ kind: "warning", message: "Bob Reyes is deleted, but we couldn't reach the Google Sheet" })
    expect(message.description).toContain("tap Copy everything to the Sheet")
    message.action!.onClick()
    expect(router.push).toHaveBeenCalledWith("/admin/tools")
  })

  it("doesn't mention a sheet when none is connected", async () => {
    await open("bob")
    await tap("Delete Bob Reyes")
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Google")
  })
})

describe("reaching out to someone under 18", () => {
  it("goes to the parent or guardian, and only calls the young person", async () => {
    await open("kyla", CORE)
    const section = screen.getByRole("region", { name: "Reach out" })
    const calls = within(section).getAllByRole("link", { name: "Call" }).map((link) => link.getAttribute("href"))
    expect(calls).toEqual(["tel:+639185550610", "tel:+639175550470"])
    expect(within(section).getByText("Their own number, for emergencies")).toBeInTheDocument()
    expect(within(section).getByRole("button", { name: "Message parent or guardian" })).toBeInTheDocument()
    expect(within(section).queryByRole("button", { name: /Message Kyla/ })).toBeNull()
    expect(document.querySelector("a[href^='sms:']")).toBeNull()
  })
})

describe("recording a seminar", () => {
  const freshStart = () => screen.getByRole("button", { name: /^Fresh Start/ })

  it("shows at once, and Undo takes it back", async () => {
    await open("bob", CORE)
    await userEvent.click(freshStart())
    expect(freshStart()).toHaveAttribute("aria-pressed", "true")
    await waitFor(() => expect(said).toHaveLength(1))
    said[0].action!.onClick()
    await waitFor(() => expect(freshStart()).toHaveAttribute("aria-pressed", "false"))
    expect(changes.map(({ body }) => body?.value)).toEqual([true, false])
  })

  it("goes back to what it was when it can't be saved, and says so", async () => {
    answer = () => ({ status: 500, body: { error: "Couldn't save that. Please try again." } })
    await open("bob", CORE)
    await userEvent.click(freshStart())
    await waitFor(() => expect(said).toEqual([expect.objectContaining({ kind: "error", message: "Fresh Start wasn't saved for Bob" })]))
    expect(freshStart()).toHaveAttribute("aria-pressed", "false")
  })
})
