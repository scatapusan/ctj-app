// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { FirstTimer } from "@/components/public/check-in/first-timer"
import { addDays, manilaDay } from "@/lib/manila"

/**
 * The "I'm new here" card, filled in standing up, in front of friends. What's
 * wrong has to be true at that moment, say what to do, and never leave a child
 * with no way forward.
 */

const send = vi.fn()
const open = () =>
  render(
    <FirstTimer
      eventId="e1"
      typed={{ email: "", mobile: "" }}
      askInviter={false}
      announce={false}
      busy={false}
      onSend={send}
      onStartOver={vi.fn()}
      onBeenHere={vi.fn()}
    />,
  )

const day = addDays(manilaDay(), -40)
const yearFor = (age: number) => String(Number(day.slice(0, 4)) - age)
async function turn(age: number) {
  await userEvent.clear(screen.getByLabelText("Day"))
  await userEvent.type(screen.getByLabelText("Day"), String(Number(day.slice(8, 10))))
  await userEvent.selectOptions(screen.getByLabelText("Month"), String(Number(day.slice(5, 7))))
  await userEvent.clear(screen.getByLabelText("Year"))
  await userEvent.type(screen.getByLabelText("Year"), yearFor(age))
}
const tapImHere = () => userEvent.click(screen.getByRole("button", { name: "I'm here" }))
const ownNumber = () => screen.getByLabelText(/^Your cellphone number/)
const guardian = () => within(screen.getByRole("group", { name: "Your parent or guardian" }))

beforeEach(() => {
  send.mockReset().mockResolvedValue(true)
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("someone who tapped too early", () => {
  it("isn't told any more that they need a number once their birthday says they don't", async () => {
    open()
    await tapImHere()
    expect(ownNumber()).toHaveAccessibleDescription("What's your cellphone number?")
    expect(screen.getByText("5 things still need fixing.")).toBeInTheDocument()

    await turn(15)
    expect(ownNumber()).not.toHaveAttribute("aria-invalid")
    expect(screen.getByLabelText("First name")).toHaveAccessibleDescription("What's your first name?")
    expect(screen.getByText("3 things still need fixing.")).toBeInTheDocument()
  })

  it("starts over with their guardian too when the year was wrong", async () => {
    open()
    await turn(15)
    await tapImHere()
    expect(guardian().getByLabelText("Their name")).toHaveAttribute("aria-invalid", "true")
    // They meant 25, and then it was 14 after all.
    await turn(25)
    await turn(14)
    expect(guardian().getByLabelText("Their name")).not.toHaveAttribute("aria-invalid")
    expect(screen.getByRole("checkbox", { name: /My parent or guardian knows/ })).not.toHaveAttribute("aria-invalid")
  })
})

describe("a number with a digit missing", () => {
  it("is pointed out in its own box, for a parent's and for their own", async () => {
    open()
    await turn(15)
    await userEvent.type(guardian().getByLabelText("Their cellphone number"), "0918 444 555")
    // The code for the Philippines doesn't make it a number from abroad.
    await userEvent.type(ownNumber(), "+63 917 123 456")
    await tapImHere()
    expect(guardian().getByLabelText("Their cellphone number")).toHaveAccessibleDescription(/has 10 digits/)
    expect(ownNumber()).toHaveAccessibleDescription(/should look like 0917 123 4567/)
    expect(send).not.toHaveBeenCalled()
  })
})

describe("a birthday that can't be", () => {
  it("still says what's wrong with it after they tap the button", async () => {
    open()
    await userEvent.type(screen.getByLabelText("Day"), "31")
    await userEvent.selectOptions(screen.getByLabelText("Month"), "2")
    await userEvent.type(screen.getByLabelText("Year"), "2010")
    await tapImHere()
    expect(screen.getByText("That date doesn't exist. Check the day.")).toBeInTheDocument()
    expect(screen.queryByText(/Finish your birthday/)).toBeNull()
    // Something that isn't a whole date yet is the form's to say.
    await userEvent.clear(screen.getByLabelText("Year"))
    await tapImHere()
    expect(screen.getByText(/Finish your birthday/)).toBeInTheDocument()
  })
})

describe("a child under 12", () => {
  it("is sent to a leader, and can go on if the year was only a slip", async () => {
    open()
    await userEvent.type(screen.getByLabelText("First name"), "Mika")
    await turn(10)
    expect(screen.getByText("Please find a leader at the door")).toBeInTheDocument()
    expect(screen.getByText(/If that birthday isn't right, just change it/)).toBeInTheDocument()
    expect(window.sessionStorage).toHaveLength(0)
    await turn(13)
    expect(screen.queryByText("Please find a leader at the door")).toBeNull()
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")
    expect(screen.getByRole("button", { name: "I'm here" })).toBeInTheDocument()
  })
})
