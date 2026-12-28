// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { LeadIt } from "@/components/public/study/lead-it"
import { LeaderNotes, LessonParts } from "@/components/public/study/lesson-parts"
import { MemoryVerse } from "@/components/public/study/memory-verse"
import type { Study } from "@/lib/api-types"
import { noteConsole } from "@/lib/left-the-console"
import { readLesson } from "@/lib/studies/reading"
import { lesson } from "../helpers/lessons"

const VERSE = { verse: "John 15:5", text: "I am the vine and you are the branches." }
const heading = () => screen.getByRole("heading", { level: 1 }).textContent
const press = (name: string) => fireEvent.click(screen.getByRole("link", { name }), { detail: 1 })

/** Time goes by between taps. */
let now = 0
const wait = (ms: number) => (now += ms)

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(performance, "now").mockImplementation(() => now)
  window.scrollTo = vi.fn()
  window.history.replaceState(null, "", "/study/the-vine/lead")
  now = 10_000
})
afterEach(() => {
  cleanup()
  noteConsole(null)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function lead(more: Partial<Study> = {}) {
  const study = lesson(more)
  render(
    <LeadIt
      lesson={study}
      verse={VERSE}
      scripture={<p>The passage</p>}
      scriptureBig={<p>The passage, in large type</p>}
      elsewhere={null}
      notes={study.leaderNotes && <LeaderNotes notes={study.leaderNotes} />}
    />,
  )
}

describe("leading a lesson", () => {
  it("goes one thing at a time, and always says where they are", () => {
    lead()
    const seen = [heading()]
    for (const button of ["Let's begin", "Next", "Next", "Next", "Next", "Next", "Finish"]) {
      wait(1000)
      press(button)
      seen.push(heading())
    }
    expect(seen).toEqual([
      "You can do this.", "Start", "Read John 15:1-11", "Question 1 of 2", "Question 2 of 2", "Live it", "Pray", "Well done!",
    ])
    // Whoever hears the screen instead of seeing it is told each new step.
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.getByText(VERSE.text)).toBeInTheDocument()
    // While they still remember it.
    expect(screen.getByRole("link", { name: "My page" })).toHaveAttribute("href", "/me")
  })

  it("ends where they have We met: in the console, for whoever came from there", () => {
    const atTheEnd = () => {
      window.history.replaceState(null, "", "/study/the-vine/lead?at=7")
      lead()
      expect(heading()).toBe("Well done!")
      const line = screen.getByText("We met").closest("p")!
      const link = within(line).getByRole("link")
      const seen = [line.textContent, link.getAttribute("href")]
      cleanup()
      return seen
    }
    expect(atTheEnd()).toEqual(["Is this your Lifeline, or someone you disciple? Open My page and tap We met.", "/me"])
    noteConsole("/admin/disciples/lifelines/concepcion")
    expect(atTheEnd()).toEqual(["Now go back to the Lifeline and tap We met.", "/admin/disciples/lifelines/concepcion"])
    // From Home, or from the lesson's own page there.
    noteConsole("/admin")
    expect(atTheEnd()).toEqual(["Is this your Lifeline, or someone you disciple? Open Disciples and tap We met.", "/admin/disciples"])
  })

  it("leaves out what the lesson doesn't have", () => {
    lead({ opener: null, questions: [], liveIt: null, prayer: null, leaderNotes: null })
    press("Let's begin")
    expect(heading()).toBe("Read John 15:1-11")
    wait(1000)
    press("Finish")
    expect(heading()).toBe("Well done!")
  })

  it("doesn't skip a question on a double tap, but keeps up with quick ones", () => {
    lead()
    press("Let's begin")
    wait(150)
    press("Next")
    expect(heading()).toBe("Start")
    for (const step of ["Read John 15:1-11", "Question 1 of 2", "Question 2 of 2"]) {
      wait(450)
      press("Next")
      expect(heading()).toBe(step)
    }
  })

  it("goes one step back with the phone's Back, and opens again where they were", async () => {
    lead()
    press("Let's begin")
    wait(1000)
    press("Next")
    await act(async () => window.history.back())
    await waitFor(() => expect(heading()).toBe("Start"))
    // Messenger took the memory it needed. The address still has the step.
    cleanup()
    lead()
    expect(heading()).toBe("Start")
  })

  it("turns pages with the arrow keys, unless a sheet is open", async () => {
    lead()
    fireEvent.keyDown(window, { key: "ArrowRight" })
    expect(heading()).toBe("Start")
    await userEvent.click(screen.getByRole("button", { name: "Notes" }))
    const sheet = within(await screen.findByRole("dialog", { name: "Notes for you" }))
    expect(sheet.getByText("Verse 6 worries some people.")).toBeInTheDocument()
    expect(sheet.getByText(/Count to ten before you say more/)).toBeInTheDocument()
    // Whatever the lesson is about, help is one tap away.
    expect(sheet.getByRole("link", { name: "1383" })).toHaveAttribute("href", "tel:1383")
    wait(1000)
    fireEvent.keyDown(window, { key: "ArrowRight" })
    expect(screen.getByRole("heading", { level: 1, hidden: true })).toHaveTextContent("Start")
  })

  it("doesn't leave the passage open over another question", async () => {
    lead()
    for (const button of ["Let's begin", "Next", "Next", "Next"]) {
      wait(1000)
      press(button)
    }
    expect(heading()).toBe("Question 2 of 2")
    await userEvent.click(screen.getByRole("button", { name: "Passage" }))
    await screen.findByRole("dialog", { name: "John 15:1-11" })
    // An older phone's Back only knows pages.
    await act(async () => window.history.back())
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(heading()).toBe("Question 1 of 2")
  })
})

describe("the memory verse", () => {
  const button = () => screen.getByRole("button", { name: /words|letters|again/ })
  /** What a screen reader says: everything but what's hidden from it. */
  const heard = () => {
    const words = screen.getByRole("figure").querySelector("blockquote")!.cloneNode(true) as HTMLElement
    words.querySelectorAll("[aria-hidden]").forEach((hidden) => hidden.remove())
    return words.textContent!.replace(/\s+/g, " ").trim()
  }

  it("hides more and more of it, then helps with first letters, and starts again", async () => {
    render(<MemoryVerse {...VERSE} />)
    expect(heard()).toBe(VERSE.text)
    const blanks = () => heard().match(/blank/g)!.length
    await userEvent.click(button())
    expect(blanks()).toBe(3)
    // Always a word beside a gap, to hold on to.
    expect(heard()).not.toMatch(/blank blank/)
    await userEvent.click(button())
    expect(blanks()).toBe(6)
    await userEvent.click(button())
    expect(heard()).toBe("I, blank a, blank t, blank v, blank a, blank y, blank a, blank t, blank b, blank.")
    await userEvent.click(button())
    expect(heard()).toBe(VERSE.text)
  })

  it("hides other words the next time, and works from the keyboard", async () => {
    render(<MemoryVerse {...VERSE} />)
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    const first = heard()
    await userEvent.keyboard("{Enter}{Enter}{Enter}{Enter}")
    expect(heard()).toMatch(/blank/)
    expect(heard()).not.toBe(first)
  })
})

describe("a lesson in Tagalog", () => {
  const show = async (over: Parameters<typeof lesson>[0] = {}) => render(<LessonParts lesson={lesson(over)} reading={await readLesson(lesson(over))} />)
  const passage = () => screen.getByRole("region", { name: /^Read/ })
  afterEach(() => window.localStorage.clear())

  it("is one tap away, with its memory verse, and the next lesson remembers it", async () => {
    await show()
    expect(passage()).toHaveTextContent("I am the true vine")
    expect(passage()).toHaveTextContent("These words are from the Berean Bible (BSB).")
    await userEvent.click(within(passage()).getByRole("button", { name: "Tagalog" }))
    expect(passage()).toHaveTextContent("Ako ang tunay na puno ng ubas")
    expect(passage()).not.toHaveTextContent("I am the true vine")
    expect(passage()).toHaveTextContent("These words are from Ang Salita ng Diyos (ASND).")
    expect(within(passage()).getByRole("link", { name: "CC BY-SA 4.0" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Memory verse" })).toHaveTextContent(/Ako ang puno ng ubas, at kayo ang aking mga sanga.*John 15:5 \(ASND\)/)
    // The same in the sheet that the questions open.
    await userEvent.click(screen.getByRole("button", { name: "See the passage" }))
    expect(await screen.findByRole("dialog")).toHaveTextContent("Ako ang tunay na puno ng ubas")
    cleanup()
    await show({ passage: "Psalm 23", memoryVerse: "Psalm 23:1" })
    expect(passage()).toHaveTextContent("Ang PANGINOON ang aking pastol")
    await userEvent.click(within(passage()).getByRole("button", { name: "English" }))
    expect(passage()).toHaveTextContent("The LORD is my shepherd")
    expect(screen.getByRole("region", { name: "Memory verse" })).toHaveTextContent("The LORD is my shepherd")
  })

  it("begins in Tagalog for whoever reads the Bible in Tagalog, until they choose English here", async () => {
    window.localStorage.setItem("ctj-bible-in", "asnd")
    await show()
    expect(passage()).toHaveTextContent("Ako ang tunay na puno ng ubas")
    await userEvent.click(within(passage()).getByRole("button", { name: "English" }))
    expect(passage()).toHaveTextContent("I am the true vine")
    // The reader is still in the one they chose there.
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("asnd")
  })

  it("isn't offered when that Bible counts the verses another way", async () => {
    await show({ passage: "2 Corinthians 13:14", memoryVerse: null })
    expect(passage()).toHaveTextContent("The grace of the Lord Jesus Christ")
    expect(within(passage()).queryByRole("button", { name: "Tagalog" })).toBeNull()
  })
})

describe("a lesson with only a title and a passage", () => {
  it("shows the passage and no empty headings", async () => {
    const bare = lesson({ opener: null, questions: [], liveIt: null, prayer: null, memoryVerse: null, bigIdea: null })
    render(<LessonParts lesson={bare} reading={await readLesson(bare)} />)
    expect(screen.getAllByRole("heading").map((one) => one.textContent)).toEqual(["Read John 15:1-11"])
    expect(screen.getByRole("region", { name: /^Read/ })).toHaveTextContent("I am the true vine")
    expect(screen.queryByRole("button", { name: "See the passage" })).toBeNull()
  })
})
