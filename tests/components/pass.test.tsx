// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { DatePlate } from "@/components/brand/date-plate"
import { Pass } from "@/components/brand/pass"
import { addDays } from "@/lib/manila"

afterEach(cleanup)

describe("the pass", () => {
  it.each(["present", "registered"] as const)("has a day short enough for its box on every day of the week (%s)", (state) => {
    for (let i = 0; i < 7; i++) {
      render(<Pass eventId="e1" eventName="Fellowship" day={addDays("2026-12-28", i)} firstName="Bea" state={state} />)
      // "Wednesday" ran over the line into the next box on a small phone.
      expect(screen.getByText("Day").nextSibling?.firstChild).toHaveTextContent(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/)
      cleanup()
    }
  })

  it("doesn't call someone who said they're coming present", () => {
    render(<Pass eventId="e1" eventName="Fellowship" day="2026-12-30" firstName="Bea" state="registered" />)
    expect(screen.getByText("Coming")).toBeInTheDocument()
    expect(screen.queryByLabelText("Present")).toBeNull()
  })
})

describe("the date on an event", () => {
  it("is real words for a screen reader, not a label it may skip", () => {
    const { container } = render(<DatePlate day="2027-01-25" />)
    const time = container.querySelector("time")!
    expect(time).toHaveAttribute("datetime", "2027-01-25")
    expect(time).not.toHaveAttribute("aria-label")
    const readOut = [...time.children].filter((part) => part.getAttribute("aria-hidden") !== "true")
    expect(readOut.map((part) => part.textContent)).toEqual(["Monday, January 25"])
  })
})
