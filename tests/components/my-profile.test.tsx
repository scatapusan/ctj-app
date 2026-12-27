// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { MyWalk } from "@/components/public/me/my-walk"
import { ApiFailure } from "@/lib/api-client"

const ID = "11111111-1111-4111-8111-111111111111"
const SIGNED_URL = "https://photos.test/signed/photo-1.jpg?token=abc"
const PIN = "739154"

let member: Record<string, unknown>
/** Who the lookup finds. */
let found: { id: string; firstName: string }
let pinSetup: { needed: boolean; asks: string[]; askLeader: boolean }
/** The PIN the pretend server accepts. */
let realPin: string
let failNextSave: ApiFailure | null

type Call = [string, { method: string; body: Record<string, unknown> }]
const callsTo = (url: string, method?: string) =>
  (api.mock.calls as Call[]).filter(([to, options]) => to === url && (!method || options.method === method)).map(([, options]) => options.body)

async function server(...[url, { method, body }]: Call) {
  if (url === "/api/attend/lookup") {
    return { people: [{ ...found, lastInitial: "P.", state: "none", attendedAt: null, core: false }], registration: null }
  }
  if (url === "/api/attend/pin-setup") {
    if (body.newPin === undefined) return pinSetup
    realPin = body.newPin as string
    return { ok: true }
  }
  if (url === "/api/attend/change-pin") {
    if (body.currentPin !== realPin) throw new ApiFailure("That's not your PIN. Try again.", 401)
    realPin = body.newPin as string
    return { ok: true }
  }
  if (url === "/api/attend/profile") {
    if (body.pin !== realPin) throw new ApiFailure("That's not your PIN. Try again.", 401)
    if (method === "PUT") {
      if (failNextSave) {
        const failure = failNextSave
        failNextSave = null
        throw failure
      }
      member = { ...member, ...(body.member as object) }
      return { member }
    }
    return { member, events: [{ id: "event-1", name: "Worship Night", day: "2026-11-27" }] }
  }
  throw new Error(`unexpected ${url}`)
}

async function findMyself(typed = "hannah@example.com") {
  render(<MyWalk today="2026-12-25" />)
  await userEvent.type(screen.getByLabelText("Email or cellphone number"), typed)
  await userEvent.click(screen.getByRole("button", { name: "Find me" }))
}
async function openMyPage() {
  await findMyself()
  await userEvent.type(await screen.findByLabelText("Your PIN"), PIN)
  await userEvent.click(screen.getByRole("button", { name: "Open" }))
  await screen.findByRole("heading", { name: "Seminars" })
}
async function edit(topic: string) {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`(Edit|Add): ${topic}`) }))
  return within(await screen.findByRole("dialog"))
}
async function typeBirthday(day: string, month: string, year: string) {
  await userEvent.type(screen.getByLabelText("Day"), day)
  await userEvent.selectOptions(screen.getByLabelText("Month"), month)
  await userEvent.type(screen.getByLabelText("Year"), year)
}
const everywhereItCouldLeak = () =>
  JSON.stringify([{ ...localStorage }, { ...sessionStorage }, window.location.href, window.history.state, document.cookie])

beforeEach(() => {
  found = { id: ID, firstName: "Hannah" }
  member = {
    id: ID,
    first_name: "Hannah",
    last_name: "Pascual",
    email: "hannah@example.com",
    contact_number: "09175550100",
    birthdate: "2007-01-05",
    photo_url: SIGNED_URL,
    photo_path: "photo-1.jpg",
  }
  pinSetup = { needed: false, asks: [], askLeader: false }
  realPin = PIN
  failNextSave = null
  api.mockReset().mockImplementation(server)
  localStorage.clear()
  sessionStorage.clear()
  window.scrollTo = () => undefined
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("a person's own page", () => {
  it("keeps the PIN out of storage, the address and the history", async () => {
    await openMyPage()
    const sheet = await edit("Contact")
    expect(everywhereItCouldLeak()).not.toContain(PIN)
    await userEvent.type(sheet.getByLabelText(/Facebook/), "hannah.p")
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(everywhereItCouldLeak()).not.toContain(PIN)
  })

  it("has someone without a PIN choose one before showing anything about them", async () => {
    pinSetup = { needed: true, asks: ["birthdate", "mobile"], askLeader: false }
    await findMyself()
    expect(await screen.findByRole("heading", { name: "First, choose a PIN" })).toBeInTheDocument()
    expect(callsTo("/api/attend/profile")).toHaveLength(0)
    expect(screen.queryByText(/Pascual/)).not.toBeInTheDocument()

    await typeBirthday("5", "January", "2007")
    await userEvent.type(screen.getByLabelText("Last 4 digits of your cellphone number"), "0100")
    await userEvent.type(screen.getByLabelText("New PIN"), "1234")
    await userEvent.click(screen.getByRole("button", { name: "Save PIN" }))
    expect(screen.getByText(/too easy to guess/)).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText("New PIN"))
    await userEvent.type(screen.getByLabelText("New PIN"), "80517")
    await userEvent.click(screen.getByRole("button", { name: "Save PIN" }))
    expect(await screen.findByRole("heading", { name: "Seminars" })).toBeInTheDocument()
    expect(callsTo("/api/attend/pin-setup").at(-1)).toEqual({ memberId: ID, birthdate: "2007-01-05", mobileLast4: "0100", newPin: "80517" })
  })

  it("doesn't ask for the number someone has only just typed, but sends its last four digits along", async () => {
    pinSetup = { needed: true, asks: ["birthdate"], askLeader: false }
    await findMyself("+63 917 555 0100")
    await screen.findByRole("heading", { name: "First, choose a PIN" })
    expect(callsTo("/api/attend/pin-setup")[0]).toEqual({ memberId: ID, mobile: "+63 917 555 0100" })
    expect(screen.queryByLabelText(/Last 4 digits/)).not.toBeInTheDocument()

    await typeBirthday("5", "January", "2007")
    await userEvent.type(screen.getByLabelText("New PIN"), "80517{Enter}")
    await screen.findByRole("heading", { name: "Seminars" })
    expect(callsTo("/api/attend/pin-setup").at(-1)).toEqual({ memberId: ID, birthdate: "2007-01-05", mobileLast4: "0100", newPin: "80517" })
  })

  it("asks someone without a number for their parent's", async () => {
    pinSetup = { needed: true, asks: ["birthdate", "guardianMobile"], askLeader: false }
    await findMyself()
    expect(await screen.findByLabelText("Last 4 digits of your parent or guardian's number")).toBeInTheDocument()
  })

  it("keeps what was typed when a save fails, and says so", async () => {
    await openMyPage()
    failNextSave = new ApiFailure("No signal. Check your connection and try again.", 0)
    const sheet = await edit("Contact")
    await userEvent.type(sheet.getByLabelText(/Address/), "12 Sampaguita St.")
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    expect(await sheet.findByRole("alert")).toHaveTextContent("Not saved. No signal.")
    expect(sheet.getByLabelText(/Address/)).toHaveValue("12 Sampaguita St.")

    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByText("12 Sampaguita St.")).toBeInTheDocument()
  })

  it("sends only what changed, and never the display link of the photo", async () => {
    await openMyPage()
    const sheet = await edit("About me")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ nickname: "Han" })
  })

  it("removes the photo only when asked to", async () => {
    await openMyPage()
    const sheet = await edit("About me")
    await userEvent.click(sheet.getByRole("button", { name: "Remove the photo" }))
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ photo_url: null })
  })

  it("saves with the new PIN after it has been changed", async () => {
    await openMyPage()
    await userEvent.click(screen.getByRole("button", { name: "Change PIN" }))
    const pinSheet = within(await screen.findByRole("dialog"))
    await userEvent.type(pinSheet.getByLabelText("Current PIN"), PIN)
    // The keyboard's Go key has to work too.
    await userEvent.type(pinSheet.getByLabelText("New PIN"), "60284{Enter}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    const sheet = await edit("About me")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].pin).toBe("60284")
  })

  it("asks for the PIN again when it was changed elsewhere, without losing what was typed", async () => {
    await openMyPage()
    const sheet = await edit("About me")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    realPin = "95173"
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))

    await userEvent.type(await screen.findByLabelText("Your PIN"), "95173{Enter}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(callsTo("/api/attend/profile", "PUT").at(-1)).toEqual({ memberId: ID, pin: "95173", member: { nickname: "Han" } })
  })

  it("stays on the page when Back was pressed while it was saving", async () => {
    await openMyPage()
    const sheet = await edit("About me")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    let finishSaving = () => {}
    api.mockImplementationOnce(async (...call: Call) => {
      await new Promise<void>((resolve) => (finishSaving = resolve))
      return server(...call)
    })
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    window.history.back()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    const back = vi.spyOn(window.history, "back")
    await act(async () => finishSaving())
    expect(await screen.findByText("Han")).toBeInTheDocument()
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })

  it("locks itself after fifteen minutes without a touch, and forgets what it showed", async () => {
    await openMyPage()
    await leaveItAlone()
    expect(screen.queryByText(/Pascual/)).not.toBeInTheDocument()
  })

  it("locks itself at once when the big screen comes up in the next tab", async () => {
    await openMyPage()
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-big-screen", newValue: "1" })))
    expect(await screen.findByText(/We locked your page/)).toBeInTheDocument()
    expect(screen.queryByText(/Pascual/)).not.toBeInTheDocument()
  })

  it("doesn't show the address we made up for someone who never gave an email", async () => {
    member.email = "guest-f0c364e3@guest.local"
    await openMyPage()
    expect(screen.queryByText(/guest.local/)).not.toBeInTheDocument()
    const sheet = await edit("Contact")
    expect(sheet.queryByDisplayValue(/guest.local/)).not.toBeInTheDocument()
    expect(sheet.getByText("You check in with your number. A leader can add an email for you.")).toBeInTheDocument()
  })

  it("catches a number with a digit missing, on either card", async () => {
    await openMyPage()
    for (const [topic, label] of [["Contact", /Cellphone number/], ["In an emergency", /Their number/]] as const) {
      const sheet = await edit(topic)
      await userEvent.clear(sheet.getByLabelText(label))
      await userEvent.type(sheet.getByLabelText(label), "0917 555 010")
      await userEvent.click(sheet.getByRole("button", { name: "Save" }))
      expect(sheet.getByLabelText(label)).toHaveAccessibleDescription(/That has 10 digits/)
      expect(sheet.getByLabelText(label)).toHaveFocus()
      await userEvent.click(sheet.getByRole("button", { name: "Cancel" }))
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    }
    expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(0)
  })

  it("lets someone change something else when their number was saved badly long ago", async () => {
    member.contact_number = "ask my mom"
    await openMyPage()
    const sheet = await edit("Contact")
    await userEvent.type(sheet.getByLabelText(/Address/), "Parang")
    await userEvent.click(sheet.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ address: "Parang" })
  })
})

/** Nobody touches the phone for sixteen minutes. */
async function leaveItAlone() {
  const now = Date.now()
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(now + 16 * 60_000)
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"))
  })
  expect(await screen.findByText(/We locked your page/)).toBeInTheDocument()
}
const typeThePin = async () => {
  await userEvent.type(await screen.findByLabelText("Your PIN"), `${PIN}{Enter}`)
  await screen.findByRole("heading", { name: "Seminars", hidden: true })
}

describe("what someone was typing when their page locked itself", () => {
  it("is put back after their PIN, in the same sheet", async () => {
    await openMyPage()
    const before = await edit("In an emergency")
    await userEvent.type(before.getByLabelText(/Who to call/), "Lorna, my mom")
    await leaveItAlone()
    // Not a word of it until the PIN.
    expect(document.body).not.toHaveTextContent(/Lorna/)
    expect(everywhereItCouldLeak()).not.toContain("Lorna")
    await typeThePin()

    const after = within(await screen.findByRole("dialog", { name: "In an emergency" }))
    expect(after.getByLabelText(/Who to call/)).toHaveValue("Lorna, my mom")
    // With the cursor behind it. All selected, the next letter would have wiped it.
    await waitFor(() => expect(after.getByLabelText(/Who to call/)).toHaveProperty("selectionStart", "Lorna, my mom".length))
    await userEvent.keyboard("!")
    expect(after.getByLabelText(/Who to call/)).toHaveValue("Lorna, my mom!")
    await userEvent.type(after.getByLabelText(/Their number/), "0918 555 0200")
    await userEvent.click(after.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({
      emergency_contact_name: "Lorna, my mom!",
      emergency_contact_number: "0918 555 0200",
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("doesn't come back as an emptied birthday, if they were halfway through one", async () => {
    await openMyPage()
    const before = await edit("About me")
    await userEvent.type(before.getByLabelText(/Nickname/), "Han")
    await userEvent.clear(before.getByLabelText("Year"))
    await leaveItAlone()
    await typeThePin()
    const after = within(await screen.findByRole("dialog"))
    expect(after.getByLabelText("Year")).toHaveValue("2007")
    await userEvent.click(after.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ nickname: "Han" })
  })

  it("is gone when somebody else is looked up", async () => {
    await openMyPage()
    const sheet = await edit("In an emergency")
    await userEvent.type(sheet.getByLabelText(/Who to call/), "Lorna, my mom")
    await leaveItAlone()
    await userEvent.click(screen.getByRole("button", { name: "Back" }))
    found = { id: "22222222-2222-4222-8222-222222222222", firstName: "Joshua" }
    await userEvent.type(await screen.findByLabelText("Email or cellphone number"), "joshua@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Find me" }))
    await typeThePin()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/Lorna/)
  })

  it("is gone once they've closed the sheet themselves", async () => {
    await openMyPage()
    const sheet = await edit("In an emergency")
    await userEvent.type(sheet.getByLabelText(/Who to call/), "Lorna, my mom")
    await userEvent.click(sheet.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await leaveItAlone()
    await typeThePin()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})

describe("changing a PIN", () => {
  async function openSheet() {
    await openMyPage()
    await userEvent.click(screen.getByRole("button", { name: "Change PIN" }))
    return within(await screen.findByRole("dialog"))
  }
  /** What a screen reader says by itself. */
  const readOut = (text: RegExp) => screen.getByText(text).closest("[aria-live=assertive]")

  it("puts the cursor in the box that's wrong, and has the reason read out", async () => {
    const sheet = await openSheet()
    await userEvent.type(sheet.getByLabelText("Current PIN"), PIN)
    await userEvent.type(sheet.getByLabelText("New PIN"), "1234")
    await userEvent.click(sheet.getByRole("button", { name: "Change PIN" }))
    expect(sheet.getByLabelText("New PIN")).toHaveFocus()
    expect(sheet.getByLabelText("New PIN")).toHaveAccessibleDescription(/too easy to guess/)
    expect(readOut(/too easy to guess/)).toBeInTheDocument()

    await userEvent.clear(sheet.getByLabelText("New PIN"))
    expect(screen.queryByText(/too easy to guess/)).not.toBeInTheDocument()
    await userEvent.type(sheet.getByLabelText("New PIN"), "60284")
    await userEvent.clear(sheet.getByLabelText("Current PIN"))
    await userEvent.type(sheet.getByLabelText("Current PIN"), "9999")
    await userEvent.click(sheet.getByRole("button", { name: "Change PIN" }))
    await waitFor(() => expect(sheet.getByLabelText("Current PIN")).toHaveFocus())
    expect(sheet.getByLabelText("Current PIN")).toHaveAccessibleDescription("That's not your PIN. Try again.")
    expect(readOut(/That's not your PIN/)).toBeInTheDocument()
  })

  it("doesn't call the old PIN wrong when the change was saved and only the reply got lost", async () => {
    const sheet = await openSheet()
    await userEvent.type(sheet.getByLabelText("Current PIN"), PIN)
    await userEvent.type(sheet.getByLabelText("New PIN"), "60284")
    api.mockImplementationOnce(async (...call: Call) => {
      await server(...call)
      throw new ApiFailure("No signal. Check your connection and try again.", 0)
    })
    await userEvent.click(sheet.getByRole("button", { name: "Change PIN" }))
    expect(await sheet.findByText(/No signal/)).toBeInTheDocument()
    await userEvent.click(sheet.getByRole("button", { name: "Change PIN" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })
})
