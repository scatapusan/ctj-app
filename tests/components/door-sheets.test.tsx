// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/checkin",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

import DoorPage from "@/app/admin/(dashboard)/checkin/page"
import { asLeader, aServer, page, sentTo, tap } from "../helpers/console-page"
import { anEvent, aPerson, FakeDoor } from "../helpers/fake-door"

const CHRISTMAS = "11111111-1111-4111-8111-111111111111"
let door: FakeDoor

async function openDoor(more = "") {
  window.history.replaceState(null, "", `/admin/checkin?event=${CHRISTMAS}${more}`)
  asLeader(<DoorPage />)
  // Hidden, because with &close=1 there's a sheet over it from the start.
  await screen.findAllByRole("button", { name: /Trisha/, hidden: true })
}
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  window.localStorage.clear()
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  door = new FakeDoor(anEvent(CHRISTMAS, "Christmas Fellowship"), [
    aPerson("aly", "Alyssa", "Concepcion", { nickname: "Aly" }),
    aPerson("bibi", "Bianca", "Soriano", { nickname: "Bibi" }),
    aPerson("josh", "Joshua", "Magno", { nickname: "Josh" }),
    aPerson("trisha", "Trisha", "Lim"),
  ])
  aServer(door)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("a new face", () => {
  const added = () => sentTo("POST", /checkin\/new$/)
  const checkIn = () => tap(screen.getByRole("button", { name: "Check in" }))
  const foldDetails = () => {
    const details = screen.getByText("Add details now").closest("details")!
    details.open = false
    return details
  }
  async function newFace(first: string, last: string) {
    await openDoor()
    tap(screen.getAllByRole("button", { name: "New face" })[0])
    await screen.findByRole("dialog", { name: "New face" })
    fill("First name", first)
    fill("Last name", last)
  }

  it("is in with two names, and gets a word about looking after them", async () => {
    await newFace("Rowena", "Tiglao")
    page.instead = ({ url }) => {
      if (!url.endsWith("/new")) return null
      door.people.push(aPerson("rowena", "Rowena", "Tiglao", { isNew: true }))
      door.putIn("rowena")
      const { id: attendanceId, at: attendedAt } = door.rows.get("rowena")!
      return { status: 200, json: { ok: true, memberId: "rowena", attendanceId, attendedAt } }
    }
    checkIn()
    await waitFor(() => expect(added()).toHaveLength(1))
    expect(added()[0].body).toMatchObject({ eventId: CHRISTMAS, member: { first_name: "Rowena", last_name: "Tiglao" } })
    expect(await screen.findByText("Introduce them to someone their age.")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("with half a birthday, opens the details and puts the cursor on what's missing", async () => {
    await newFace("Zed", "Tester")
    fill("Day", "5")
    fill("Month", "6")
    const details = foldDetails()
    checkIn()
    await waitFor(() => expect(screen.getByLabelText("Year")).toHaveFocus())
    expect(details.open).toBe(true)
    expect(screen.getByLabelText("Year")).toHaveAccessibleDescription("Finish the birthday, or clear it.")
    expect(added()).toHaveLength(0)
  })

  it("won't take a number that can't be called, theirs or a parent's", async () => {
    await newFace("Zed", "Tester")
    fill("Cellphone number", "0917 555 123")
    fill("Their number", "0918 444 555")
    foldDetails()
    checkIn()
    await waitFor(() => expect(screen.getByLabelText("Cellphone number")).toHaveFocus())
    const tenDigits = "That has 10 digits. A cellphone number has 11, like 0917 123 4567."
    expect(screen.getByLabelText("Cellphone number")).toHaveAccessibleDescription(tenDigits)
    expect(screen.getByLabelText("Their number")).toHaveAccessibleDescription(tenDigits)

    // The message goes while it's being fixed. The other one is still wrong.
    fill("Cellphone number", "0917 555 1234")
    expect(screen.getByLabelText("Cellphone number")).not.toHaveAttribute("aria-invalid")
    checkIn()
    await waitFor(() => expect(screen.getByLabelText("Their number")).toHaveFocus())
    expect(added()).toHaveLength(0)
  })

  it("asks when somebody like that is on file, and checks that person in if it's them", async () => {
    await newFace("Josh", "Magno")
    page.instead = ({ url }) =>
      url.endsWith("/new")
        ? { status: 409, json: { error: "Someone like this is already on file.", code: "MAYBE_SAME", people: [{ memberId: "josh", name: "Joshua Magno", nickname: "Josh", lastSeen: null }] } }
        : null
    checkIn()
    expect(await screen.findByRole("dialog", { name: "Is this them?" })).toHaveTextContent("Called Josh. Hasn't been to an event yet.")
    tap(screen.getByRole("button", { name: "That's them: Joshua Magno" }))
    await waitFor(() => expect(door.rows.has("josh")).toBe(true))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("shows who's in, though they were put on file after this phone loaded its list", async () => {
    await newFace("Rhian", "Selfie")
    door.people.push(aPerson("rhian", "Rhian", "Selfie"))
    page.instead = ({ url }) =>
      url.endsWith("/new")
        ? { status: 409, json: { error: "Someone like this is already on file.", code: "MAYBE_SAME", people: [{ memberId: "rhian", name: "Rhian Selfie", nickname: null, lastSeen: null }] } }
        : null
    checkIn()
    tap(await screen.findByRole("button", { name: "That's them: Rhian Selfie" }))
    expect(await screen.findByText("Rhian is here")).toBeInTheDocument()
    expect(door.rows.has("rhian")).toBe(true)
  })

  it("isn't asked about whoever invited them while there's nowhere to keep it", async () => {
    door.canSaveHeadcount = false
    await newFace("Zed", "Tester")
    expect(screen.getByLabelText("Nickname")).toBeInTheDocument()
    expect(screen.queryByLabelText("Who invited them?")).toBeNull()
  })
})

describe("closing the door", () => {
  const count = (value: string) => fill("People in the room", value)
  const closed = () => sentTo("POST", new RegExp(`/events/${CHRISTMAS}/door$`))

  beforeEach(() => ["aly", "bibi", "josh"].forEach((memberId) => door.putIn(memberId)))

  it("compares the room with the list, keeps the number, and shows how it went", async () => {
    await openDoor("&close=1")
    await screen.findByRole("dialog", { name: "How many people are in the room?" })
    count("5")
    expect(screen.getByText("2 more than the list. Close enough.")).toBeInTheDocument()
    count("2")
    expect(screen.getByText("1 fewer than the list. Close enough.")).toBeInTheDocument()
    count("9")
    expect(screen.getByText("6 people aren't on the list yet.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Find them" })).toBeInTheDocument()
    count("4")
    tap(screen.getByRole("button", { name: "Close the door" }))
    expect(await screen.findByRole("dialog", { name: "How it went" })).toHaveTextContent("4 in the room, 3 on the list")
    expect(closed().map(({ body }) => body)).toEqual([{ headcount: 4 }])
  })

  it("wants the room counted first", async () => {
    await openDoor("&close=1")
    tap(await screen.findByRole("button", { name: "Close the door" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Count the room first, then type the number.")
    expect(closed()).toHaveLength(0)
  })

  it("doesn't insist on a number that can't be kept yet", async () => {
    door.canSaveHeadcount = false
    await openDoor("&close=1")
    tap(await screen.findByRole("button", { name: "See how it went" }))
    expect(await screen.findByRole("dialog", { name: "How it went" })).toHaveTextContent("3 people came")
    expect(screen.queryByRole("alert")).toBeNull()
    expect(closed()).toHaveLength(0)
  })

  it("says when some check-ins haven't reached the list yet", async () => {
    await openDoor()
    page.instead = ({ method }) => (method === "POST" || method === "DELETE" ? "no signal" : null)
    tap(screen.getAllByRole("button", { name: /Aly/ })[0])
    tap(await screen.findByRole("button", { name: /Undo check-in/ }))
    tap((await screen.findAllByRole("button", { name: "Close the door" }))[0])
    expect(await screen.findByRole("dialog")).toHaveTextContent("1 undo is still waiting on this phone. Keep the app open until there's signal.")
  })
})
