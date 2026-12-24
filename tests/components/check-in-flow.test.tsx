// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CheckIn, type CheckInProps } from "@/components/public/check-in/check-in"
import { api, ApiFailure } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"

/**
 * What happens at the church door, on one phone that several people may use.
 * These are about what goes wrong there: someone checked in who never tapped,
 * one tap sent twice, answers lost to a bad signal, a child signed up without
 * their parent knowing, and one person's details left on screen for the next.
 */

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  api: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const call = vi.mocked(api)
const today = manilaDay()

const event: CheckInProps["event"] = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Christmas Fellowship",
  day: today,
  startTime: "15:00:00",
  location: null,
  mode: "checkin",
  window: "open",
}

const bea: KnownPerson = { id: "bea", firstName: "Bea", lastInitial: "S.", state: "none", attendedAt: null, arrival: null }

const passFor = (person: Pick<KnownPerson, "id" | "firstName" | "lastInitial">, more: Partial<PassInfo> = {}): PassInfo => ({
  memberId: person.id,
  firstName: person.firstName,
  lastInitial: person.lastInitial,
  attendedAt: `${today}T07:12:00.000Z`,
  already: false,
  arrival: 12,
  group: "youth",
  steps: 3,
  ...more,
})

function open(props: Partial<CheckInProps> = {}) {
  return render(
    <CheckIn
      event={event}
      today={today}
      remembered={[]}
      passes={[]}
      next={null}
      leaderPhone={false}
      isNew={false}
      askInviter
      {...props}
    />,
  )
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const sent = (url: string) => call.mock.calls.filter(([to]) => to === url)
const bodyOf = (url: string, nth = 0) => sent(url)[nth][1]!.body as Record<string, unknown>

/** A birthday that makes someone this old today. */
const born = (age: number) => {
  const day = addDays(today, -40)
  return { year: String(Number(day.slice(0, 4)) - age), month: String(Number(day.slice(5, 7))), day: String(Number(day.slice(8, 10))) }
}

async function fillCard({ age }: { age: number }) {
  const birthday = born(age)
  await userEvent.type(screen.getByLabelText("First name"), "Mika")
  await userEvent.type(screen.getByLabelText("Last name"), "Reyes")
  await userEvent.type(screen.getByLabelText("Day"), birthday.day)
  await userEvent.selectOptions(screen.getByLabelText("Month"), birthday.month)
  await userEvent.type(screen.getByLabelText("Year"), birthday.year)
}

async function findAndCheckIn(person: KnownPerson, email: string) {
  call.mockResolvedValueOnce({ people: [{ ...person, core: false }], registration: null })
  await userEvent.type(screen.getByLabelText("Email o cellphone number"), email)
  await userEvent.click(button("Hanapin ako"))
  call.mockResolvedValueOnce({ passes: [passFor(person)] })
  await userEvent.click(await screen.findByRole("button", { name: "Oo, nandito na ako" }))
  await screen.findByRole("button", { name: "Check in a kasama" })
}

beforeEach(() => {
  call.mockReset()
  window.sessionStorage.clear()
  window.history.replaceState(null, "")
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  // jsdom has no layout, and the tick boxes measure themselves.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(cleanup)

describe("someone this phone remembers", () => {
  it("is greeted, and not checked in until they tap", async () => {
    open({ remembered: [bea] })
    expect(screen.getByRole("heading", { level: 1, name: "Kumusta, Bea!" })).toBeInTheDocument()
    expect(call).not.toHaveBeenCalled()

    call.mockResolvedValueOnce({ passes: [passFor(bea)] })
    await userEvent.click(button("Oo, nandito na ako"))
    expect(await screen.findByRole("heading", { level: 1, name: "Ayan, nandito ka na, Bea!" })).toHaveFocus()
    expect(bodyOf("/api/attend/check-in")).toEqual({ eventId: event.id, memberIds: ["bea"] })
  })

  it("sends one request for a double tap", async () => {
    let reply: (value: unknown) => void = () => {}
    call.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
    open({ remembered: [bea] })
    await userEvent.dblClick(button("Oo, nandito na ako"))
    expect(button("Sandali lang")).toHaveAttribute("aria-busy", "true")
    expect(sent("/api/attend/check-in")).toHaveLength(1)
    await act(async () => reply({ passes: [passFor(bea)] }))
    expect(screen.getByLabelText("Present")).toBeInTheDocument()
  })

  it("stays on the step and says why when it didn't go through", async () => {
    call.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    open({ remembered: [bea] })
    await userEvent.click(button("Oo, nandito na ako"))
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal")
    expect(screen.getByRole("heading", { level: 1, name: "Kumusta, Bea!" })).toBeInTheDocument()

    call.mockResolvedValueOnce({ passes: [passFor(bea)] })
    await userEvent.click(button("Oo, nandito na ako"))
    expect(await screen.findByLabelText("Present")).toBeInTheDocument()
  })

  it("offers today's event when this page was left open since another day", async () => {
    call.mockRejectedValueOnce(new ApiFailure("Christmas Fellowship was on Biyernes, Dec 25.", 409, "NOT_OPEN"))
    open({ remembered: [bea] })
    await userEvent.click(button("Oo, nandito na ako"))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Christmas Fellowship was on")
    expect(within(alert).getByRole("link", { name: "Tingnan ang event ngayon" })).toHaveAttribute("href", "/attend")
  })

  it("checks in only the siblings who are ticked", async () => {
    open({ remembered: [bea, { ...bea, id: "kyla", firstName: "Kyla" }, { ...bea, id: "josh", firstName: "Josh" }] })
    expect(button("Pumili muna")).toBeDisabled()
    await userEvent.click(screen.getByRole("checkbox", { name: "Bea S." }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Josh S." }))
    call.mockResolvedValueOnce({ passes: [passFor(bea), passFor({ ...bea, id: "josh", firstName: "Josh" })] })
    await userEvent.click(button("Nandito na kaming 2"))
    expect(await screen.findAllByLabelText("Present")).toHaveLength(2)
    expect(bodyOf("/api/attend/check-in").memberIds).toEqual(["bea", "josh"])
  })

  it("shows the pass of someone who is already in, without asking or sending anything", () => {
    open({ remembered: [{ ...bea, state: "attended", attendedAt: `${today}T07:12:00.000Z` }], passes: [passFor(bea, { already: true })] })
    expect(screen.getByLabelText("Present")).toBeInTheDocument()
    expect(screen.getByText("Naka-check in ka na kanina, 3:12 PM.")).toBeInTheDocument()
    expect(call).not.toHaveBeenCalled()
  })
})

describe("the phone changing hands", () => {
  it("doesn't show a late reply to whoever pressed Back", async () => {
    let reply: (value: unknown) => void = () => {}
    call.mockResolvedValueOnce({ people: [{ ...bea, core: false }], registration: null })
    open()
    await userEvent.type(screen.getByLabelText("Email o cellphone number"), "bea@gmail.com")
    await userEvent.click(button("Hanapin ako"))
    call.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
    await userEvent.click(await screen.findByRole("button", { name: "Oo, nandito na ako" }))

    act(() => window.history.back())
    await screen.findByRole("heading", { level: 1, name: "Sino ka?" })
    await act(async () => reply({ passes: [passFor(bea)] }))
    expect(screen.queryByLabelText("Present")).toBeNull()
    expect(screen.getByLabelText("Email o cellphone number")).toHaveValue("")
  })

  it("starts clean for a companion", async () => {
    open()
    await findAndCheckIn(bea, "bea@gmail.com")
    await userEvent.click(button("Check in a kasama"))
    expect(screen.getByRole("heading", { level: 1, name: "Sino ang kasama mo?" })).toHaveFocus()
    expect(screen.getByLabelText("Email o cellphone number")).toHaveValue("")
    expect(screen.queryByText(/Bea/)).toBeNull()

    await userEvent.click(button("Bago ako dito"))
    for (const box of screen.getAllByRole("textbox")) expect(box).toHaveValue("")
  })

  it("forgets a half-finished card when a companion is next", async () => {
    open()
    await userEvent.click(button("Bago ako dito"))
    await userEvent.type(screen.getByLabelText("First name"), "Mika")
    act(() => window.history.back())
    await screen.findByLabelText("Email o cellphone number")
    await findAndCheckIn(bea, "bea@gmail.com")
    await userEvent.click(button("Check in a kasama"))
    await userEvent.click(button("Bago ako dito"))
    expect(screen.getByLabelText("First name")).toHaveValue("")
    expect(screen.queryByText(/Mika/)).toBeNull()
  })

  it("offers to remember someone on their own phone, and only once", async () => {
    open()
    await findAndCheckIn(bea, "bea@gmail.com")
    call.mockResolvedValueOnce({ ok: true })
    await userEvent.click(button("Oo"))
    expect(await screen.findByText(/tanda ka na ng phone/)).toBeInTheDocument()
    expect(bodyOf("/api/attend/remember")).toEqual({ memberIds: ["bea"] })

    await userEvent.click(button("Check in a kasama"))
    act(() => window.history.back())
    await screen.findByLabelText("Present")
    expect(screen.queryByText(/Tandaan ka namin/)).toBeNull()

    await userEvent.click(button("Check in a kasama"))
    await findAndCheckIn({ ...bea, id: "kyla", firstName: "Kyla" }, "kyla@gmail.com")
    expect(screen.queryByText(/Tandaan ka namin/)).toBeNull()
  })

  it("never offers that on a leader's phone", async () => {
    open({ leaderPhone: true })
    await findAndCheckIn(bea, "bea@gmail.com")
    expect(screen.queryByText(/Tandaan ka namin/)).toBeNull()
  })
})

describe("a first-timer", () => {
  it("under 18 needs a guardian and their go-ahead", async () => {
    open({ isNew: true })
    expect(screen.queryByRole("group", { name: "Parent o guardian mo" })).toBeNull()
    await fillCard({ age: 15 })
    const guardian = screen.getByRole("group", { name: "Parent o guardian mo" })
    await userEvent.type(within(guardian).getByLabelText("Pangalan nila"), "Liza Reyes")
    await userEvent.type(within(guardian).getByLabelText("Cellphone number nila"), "0917 555 0101")
    await userEvent.click(screen.getByRole("checkbox", { name: /Okay sa akin/ }))
    await userEvent.click(button("Nandito na ako"))

    const consent = screen.getByRole("checkbox", { name: /Alam ng magulang o guardian ko/ })
    await waitFor(() => expect(consent).toHaveFocus())
    expect(consent).toHaveAccessibleDescription("Kailangang alam ng magulang o guardian mo.")
    expect(call).not.toHaveBeenCalled()

    await userEvent.click(consent)
    call.mockResolvedValueOnce({ passes: [passFor({ id: "mika", firstName: "Mika", lastInitial: "R." }, { steps: 1 })] })
    await userEvent.click(button("Nandito na ako"))
    expect(await screen.findByText("First time mo dito! Welcome sa CTJ.")).toBeInTheDocument()
    expect(bodyOf("/api/attend/register")).toMatchObject({
      guardianConsent: true,
      member: { emergency_contact_name: "Liza Reyes", emergency_contact_number: "0917 555 0101", contact_number: "" },
    })
  })

  it("under 12 is sent to a leader, and asked nothing more", async () => {
    open({ isNew: true })
    await fillCard({ age: 9 })
    expect(screen.getByText("Under 12 ka pa!")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Nandito na ako" })).toBeNull()
    expect(screen.queryByLabelText("Cellphone number mo")).toBeNull()
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("keeps their answers and the same id through a failed send", async () => {
    open({ isNew: true })
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Cellphone number mo"), "0917 123 4567")
    await userEvent.click(screen.getByRole("checkbox", { name: /Okay sa akin/ }))
    call.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    await userEvent.click(button("Nandito na ako"))
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal")
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")

    // The phone dropped the tab in the background, and they came back to it.
    cleanup()
    open({ isNew: true })
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")
    expect(screen.getByLabelText("Year")).toHaveValue(born(24).year)
    call.mockResolvedValueOnce({ passes: [passFor({ id: "mika", firstName: "Mika", lastInitial: "R." })] })
    await userEvent.click(button("Nandito na ako"))
    await screen.findByLabelText("Present")
    expect(bodyOf("/api/attend/register", 1)).toEqual(bodyOf("/api/attend/register", 0))
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("keeps their answers when it fails after they pressed Back", async () => {
    open()
    await userEvent.click(button("Bago ako dito"))
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Cellphone number mo"), "0917 123 4567")
    await userEvent.click(screen.getByRole("checkbox", { name: /Okay sa akin/ }))
    let fail: (reason: unknown) => void = () => {}
    call.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    await userEvent.click(button("Nandito na ako"))
    act(() => window.history.back())
    await screen.findByRole("heading", { level: 1, name: "Sino ka?" })
    await act(async () => fail(new ApiFailure("No signal.", 0)))

    await userEvent.click(button("Bago ako dito"))
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")
    expect(screen.getByText(/Itinuloy namin/)).toHaveTextContent("Mika")
  })

  it("goes to the first thing that's missing", async () => {
    open({ isNew: true })
    await userEvent.click(button("Nandito na ako"))
    await waitFor(() => expect(screen.getByLabelText("First name")).toHaveFocus())
    expect(screen.getByLabelText("First name")).toHaveAccessibleDescription("Anong first name mo?")
    expect(call).not.toHaveBeenCalled()
  })

  it("whose email is on file can go and check in with it", async () => {
    open({ isNew: true })
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Cellphone number mo"), "0917 123 4567")
    await userEvent.type(screen.getByLabelText(/^Email/), "mika@gmail.com")
    await userEvent.click(screen.getByRole("checkbox", { name: /Okay sa akin/ }))
    call.mockRejectedValueOnce(new ApiFailure("Someone's already using that email.", 409, undefined, { field: "email" }))
    await userEvent.click(button("Nandito na ako"))
    await waitFor(() => expect(screen.getByLabelText(/^Email/)).toHaveFocus())
    await userEvent.click(button(/Ako 'yon/))
    expect(await screen.findByLabelText("Email o cellphone number")).toHaveValue("mika@gmail.com")
  })
})
