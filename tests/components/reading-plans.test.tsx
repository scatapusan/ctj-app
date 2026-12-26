// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PlanDayRead } from "@/components/public/study/plan-day-read"
import { PlanDays } from "@/components/public/study/plan-days"
import { PlanRow } from "@/components/public/study/plan-row"
import { Toaster } from "@/components/ui/toaster"
import { readPassages } from "@/lib/bible/text"
import { PLANS, planBriefs } from "@/lib/studies/plans"

const start = planBriefs[0]
const others = planBriefs.slice(1)
const passages = PLANS[0].days.map((day) => day.passage)

const kept = () => JSON.parse(localStorage.getItem("ctj-plans") ?? "{}")
const have = (ticks: Record<string, number[]>) => localStorage.setItem("ctj-plans", JSON.stringify(ticks))
const box = (day: number) => screen.getByRole("checkbox", { name: `I've read day ${day}` })
const showPlan = () =>
  render(
    <>
      <PlanDays plan={start} passages={passages} others={others} />
      <Toaster />
    </>,
  )
const showDay = (day: number) => render(<PlanDayRead plan={start} day={day} others={others} />)

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe("every plan", () => {
  it("has a passage and a question for each day, and all of them are in the Bible", async () => {
    for (const { title, days } of PLANS) {
      for (const { passage, ask } of days) {
        const read = await readPassages(passage)
        expect(read, `${title}: ${passage}`).not.toBeNull()
        // The verses of a day can be chosen together, so they're from one book.
        expect(new Set(read!.map(({ ref }) => ref.book)).size, passage).toBe(1)
        expect(ask, passage).toMatch(/\?/)
      }
    }
  })
})

describe("the days of a plan", () => {
  it("offers the first one that isn't ticked, and ticking takes one tap", async () => {
    const user = userEvent.setup()
    showPlan()
    expect(screen.getByRole("link", { name: /Read day 1/ })).toHaveAttribute("href", "/study/plans/start-here/1")
    await user.click(box(1))
    await user.click(box(2))
    await user.click(box(4))
    // Day 3 was skipped. That means nothing, and it's simply the next one.
    expect(screen.getByRole("link", { name: /Read day 3\s*Psalm 23/ })).toHaveAttribute("href", "/study/plans/start-here/3")
    expect(kept()).toEqual({ "start-here": [1, 2, 4] })
    await user.click(box(2))
    expect(kept()).toEqual({ "start-here": [1, 4] })
  })

  it("starts again only after a yes, and leaves the other plans alone", async () => {
    have({ "start-here": [1, 2], mark: [1] })
    const user = userEvent.setup()
    showPlan()
    await user.click(screen.getByRole("button", { name: "Start again" }))
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }))
    expect(kept()).toEqual({ "start-here": [1, 2], mark: [1] })
    await user.click(screen.getByRole("button", { name: "Start again" }))
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Start again" }))
    expect(kept()).toEqual({ "start-here": [], mark: [1] })
    expect(screen.getByRole("link", { name: /Read day 1/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Start again" })).toBeNull()
  })

  it("says well done when the last one is ticked, and offers a plan they haven't finished", async () => {
    have({ "start-here": [1, 2, 3, 4, 5, 6], mark: PLANS[1].days.map((_, i) => i + 1), john: [1, 2] })
    const user = userEvent.setup()
    showPlan()
    await user.click(box(7))
    expect(await screen.findByText("Well done! You've read all 7 days.")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /Read day/ })).toBeNull()
    const next = screen.getByRole("link", { name: /John in 21 days/ })
    expect(next).toHaveTextContent("Day 3 is next")
    // Once is enough. Another day it only says so.
    cleanup()
    render(<PlanDays plan={start} passages={passages} others={others} />)
    expect(screen.getByText("You've read all 7 days.")).toBeInTheDocument()
    expect(screen.queryByText(/Well done/)).toBeNull()
  })

  it("never counts, scores or dates anything", () => {
    have({ "start-here": [1, 2] })
    const { container } = showPlan()
    expect(container.textContent).not.toMatch(/%|percent|streak|in a row|behind|late|missed/i)
  })
})

describe("a day of a plan", () => {
  it("is ticked with one tap, and then the way on is right there", async () => {
    have({ "start-here": [1, 2] })
    const user = userEvent.setup()
    showDay(3)
    await user.click(screen.getByRole("button", { name: "I've read this" }))
    expect(kept()["start-here"]).toEqual([1, 2, 3])
    expect(screen.getByRole("status")).toHaveTextContent("You've read day 3.")
    expect(screen.getByRole("link", { name: "Go on to day 4" })).toHaveAttribute("href", "/study/plans/start-here/4")
    expect(document.body).not.toHaveFocus()

    // By keyboard, because a second click this soon counts as the same tap (see below).
    screen.getByRole("button", { name: "Undo" }).focus()
    await user.keyboard("{Enter}")
    expect(kept()["start-here"]).toEqual([1, 2])
    expect(screen.getByRole("button", { name: "I've read this" })).toBeInTheDocument()
  })

  it("doesn't take the second tap of a double tap for 'go on'", async () => {
    showDay(1)
    const wentOn = vi.fn((event: Event) => event.preventDefault())
    document.body.addEventListener("click", wentOn)
    const tap = (target: Element) =>
      target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: 180, clientY: 500 }))
    tap(screen.getByRole("button", { name: "I've read this" }))
    const on = await screen.findByRole("link", { name: "Go on to day 2" })
    wentOn.mockClear()
    await new Promise((resolve) => setTimeout(resolve, 60))
    tap(on)
    expect(wentOn).not.toHaveBeenCalled()
    document.body.removeEventListener("click", wentOn)
  })

  it("goes back for a day that was skipped once the last one is read", () => {
    have({ "start-here": [1, 2, 4, 5, 6, 7] })
    showDay(7)
    expect(screen.getByRole("link", { name: "Go on to day 3" })).toBeInTheDocument()
  })

  it("says well done for the last one, warmly and once", async () => {
    have({ "start-here": [1, 2, 3, 4, 5, 6] })
    const user = userEvent.setup()
    showDay(7)
    await user.click(screen.getByRole("button", { name: "I've read this" }))
    expect(screen.getByRole("heading", { name: "Well done!" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Mark in 16 days/ })).toBeInTheDocument()
    cleanup()
    showDay(7)
    expect(screen.queryByText("Well done!")).toBeNull()
    expect(screen.getByText("You've read all 7 days.")).toBeInTheDocument()
  })
})

describe("the row of plans", () => {
  it("puts one they're in the middle of first, and says which day is next", () => {
    have({ letters: [1, 2], mark: PLANS[1].days.map((_, i) => i + 1) })
    render(<PlanRow />)
    const cards = screen.getAllByRole("link")
    expect(cards).toHaveLength(PLANS.length)
    expect(cards[0]).toHaveTextContent(/Three short letters.*Day 3 is next/)
    expect(cards[1]).toHaveTextContent(/Start here.*7 days/)
  })
})
