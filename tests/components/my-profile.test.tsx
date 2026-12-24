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
let pinSetup: { needed: boolean; asks: string[]; askLeader: boolean }
/** The PIN the pretend server accepts. */
let realPin: string
let failNextSave: ApiFailure | null

type Call = [string, { method: string; body: Record<string, unknown> }]
const callsTo = (url: string, method?: string) =>
  (api.mock.calls as Call[]).filter(([to, options]) => to === url && (!method || options.method === method)).map(([, options]) => options.body)

async function server(...[url, { method, body }]: Call) {
  if (url === "/api/attend/lookup") {
    return { people: [{ id: ID, firstName: "Hannah", lastInitial: "P.", state: "none", attendedAt: null, core: false }], registration: null }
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

async function findMyself() {
  render(<MyWalk today="2026-12-25" />)
  await userEvent.type(screen.getByLabelText("Email o cellphone number"), "hannah@example.com")
  await userEvent.click(screen.getByRole("button", { name: "Hanapin ako" }))
}
async function openMyPage() {
  await findMyself()
  await userEvent.type(await screen.findByLabelText("PIN mo"), PIN)
  await userEvent.click(screen.getByRole("button", { name: "Buksan" }))
  await screen.findByRole("heading", { name: "Seminars" })
}
async function edit(topic: string) {
  await userEvent.click(screen.getByRole("button", { name: `Baguhin: ${topic}` }))
  return within(await screen.findByRole("dialog"))
}
const everywhereItCouldLeak = () =>
  JSON.stringify([{ ...localStorage }, { ...sessionStorage }, window.location.href, window.history.state, document.cookie])

beforeEach(() => {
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

describe("Ang lakad ko", () => {
  it("keeps the PIN out of storage, the address and the history", async () => {
    await openMyPage()
    const sheet = await edit("Contact")
    expect(everywhereItCouldLeak()).not.toContain(PIN)
    await userEvent.type(sheet.getByLabelText(/Facebook/), "hannah.p")
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(everywhereItCouldLeak()).not.toContain(PIN)
  })

  it("has someone without a PIN choose one before showing anything about them", async () => {
    pinSetup = { needed: true, asks: ["mobile"], askLeader: false }
    await findMyself()
    expect(await screen.findByRole("heading", { name: "Gawa muna tayo ng PIN mo" })).toBeInTheDocument()
    expect(callsTo("/api/attend/profile")).toHaveLength(0)
    expect(screen.queryByText(/Pascual/)).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Huling 4 digits/), "0100")
    await userEvent.type(screen.getByLabelText("Bagong PIN"), "1234")
    await userEvent.click(screen.getByRole("button", { name: "I-save ang PIN" }))
    expect(screen.getByText(/too easy to guess/)).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText("Bagong PIN"))
    await userEvent.type(screen.getByLabelText("Bagong PIN"), "80517")
    await userEvent.click(screen.getByRole("button", { name: "I-save ang PIN" }))
    expect(await screen.findByRole("heading", { name: "Seminars" })).toBeInTheDocument()
    expect(callsTo("/api/attend/pin-setup").at(-1)).toEqual({ memberId: ID, mobileLast4: "0100", newPin: "80517" })
  })

  it("keeps what was typed when a save fails, and says so", async () => {
    await openMyPage()
    failNextSave = new ApiFailure("No signal. Check your connection and try again.", 0)
    const sheet = await edit("Contact")
    await userEvent.type(sheet.getByLabelText(/Address/), "12 Sampaguita St.")
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    expect(await sheet.findByRole("alert")).toHaveTextContent("Hindi na-save. No signal.")
    expect(sheet.getByLabelText(/Address/)).toHaveValue("12 Sampaguita St.")

    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByText("12 Sampaguita St.")).toBeInTheDocument()
  })

  it("sends only what changed, and never the display link of the photo", async () => {
    await openMyPage()
    const sheet = await edit("Ako")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ nickname: "Han" })
  })

  it("removes the photo only when asked to", async () => {
    await openMyPage()
    const sheet = await edit("Ako")
    await userEvent.click(sheet.getByRole("button", { name: "Tanggalin ang photo" }))
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].member).toEqual({ photo_url: null })
  })

  it("saves with the new PIN after it has been changed", async () => {
    await openMyPage()
    await userEvent.click(screen.getByRole("button", { name: "Palitan ang PIN" }))
    const pinSheet = within(await screen.findByRole("dialog"))
    await userEvent.type(pinSheet.getByLabelText("PIN mo ngayon"), PIN)
    // The keyboard's Go key has to work too.
    await userEvent.type(pinSheet.getByLabelText("Bagong PIN"), "60284{Enter}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    const sheet = await edit("Ako")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
    await waitFor(() => expect(callsTo("/api/attend/profile", "PUT")).toHaveLength(1))
    expect(callsTo("/api/attend/profile", "PUT")[0].pin).toBe("60284")
  })

  it("asks for the PIN again when it was changed elsewhere, without losing what was typed", async () => {
    await openMyPage()
    const sheet = await edit("Ako")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    realPin = "95173"
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))

    await userEvent.type(await screen.findByLabelText("PIN mo"), "95173{Enter}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(callsTo("/api/attend/profile", "PUT").at(-1)).toEqual({ memberId: ID, pin: "95173", member: { nickname: "Han" } })
  })

  it("stays on the page when Back was pressed while it was saving", async () => {
    await openMyPage()
    const sheet = await edit("Ako")
    await userEvent.type(sheet.getByLabelText(/Nickname/), "Han")
    let finishSaving = () => {}
    api.mockImplementationOnce(async (...call: Call) => {
      await new Promise<void>((resolve) => (finishSaving = resolve))
      return server(...call)
    })
    await userEvent.click(sheet.getByRole("button", { name: "I-save" }))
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
    const now = Date.now()
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(now + 16 * 60_000)
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"))
    })
    expect(await screen.findByText(/Ni-lock muna namin/)).toBeInTheDocument()
    expect(screen.queryByText(/Pascual/)).not.toBeInTheDocument()
  })
})
