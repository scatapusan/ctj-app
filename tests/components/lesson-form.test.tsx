// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { LessonForm } from "@/components/admin/studies/lesson-form"
import type { Study } from "@/lib/api-types"
import { aLibrary, asLeader, lesson, server } from "../helpers/lessons"

/** Someone writes for an hour, on a phone, with one bar of signal. None of it may get lost. */

const onSaved = vi.fn()
const onClose = vi.fn()

function open(study?: Study) {
  return asLeader(
    <LessonForm study={study} studies={server.studies} seriesNames={["First steps", "I am"]} onClose={onClose} onSaved={onSaved} />,
  )
}
/** They close the tab, or the phone does it for them. */
const closeTheTab = () => cleanup()

const save = (name = "Save as a draft") => userEvent.click(screen.getByRole("button", { name }))
const field = (label: string) => screen.getByLabelText(label)
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const questions = () => screen.queryAllByLabelText(/^Question \d+$/).map((box) => (box as HTMLTextAreaElement).value)

beforeEach(() => {
  window.localStorage.clear()
  vi.clearAllMocks()
  aLibrary(lesson())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("writing a lesson", () => {
  it("needs a title and a passage, and nothing else", async () => {
    open()
    await save()
    expect(screen.getByText("Give the lesson a title.")).toBeInTheDocument()
    expect(field("Title")).toHaveFocus()
    fill("Title", "Salt and light")
    await save()
    expect(field("Passage")).toHaveFocus()
    expect(server.sent).toEqual([])

    fill("Passage", "Matthew 5:13-16")
    await save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(server.sent[0].body).toEqual({
      id: onSaved.mock.calls[0][0],
      title: "Salt and light",
      passage: "Matthew 5:13-16",
      series: "",
      position: null,
      bigIdea: "",
      opener: "",
      questions: [],
      liveIt: "",
      prayer: "",
      memoryVerse: "",
      leaderNotes: "",
    })
  })

  it("shows the words of the passage, and writes it our way when they leave the box", async () => {
    open()
    fill("Passage", "jn 15:5")
    fireEvent.focus(field("Passage"))
    expect(await screen.findByRole("group", { name: "John 15:5" })).toHaveTextContent("I am the vine and you are the branches")
    fireEvent.blur(field("Passage"))
    expect(field("Passage")).toHaveValue("John 15:5")
    fill("Passage", "John 3:99")
    expect(await screen.findByText(/couldn't find that passage/)).toBeInTheDocument()
  })

  it("puts it after the last one in its series, and asks for the name of a new one", async () => {
    open()
    fill("Title", "Salt and light")
    fill("Passage", "Matthew 5:13-16")
    await userEvent.selectOptions(field("Series"), "I am")
    expect(field("Place in it")).toHaveValue(7)
    await userEvent.selectOptions(field("Series"), "A new series")
    await save()
    expect(screen.getByText("Give the series a name, or choose None.")).toBeInTheDocument()
    expect(field("Name of the new series")).toHaveFocus()
    fill("Name of the new series", "Kingdom life")
    await save()
    await waitFor(() => expect(server.sent[0].body).toMatchObject({ series: "Kingdom life", position: 1 }))
  })
})

describe("the questions", () => {
  it("can be pasted all at once, moved and taken out, and a tap by mistake can be undone", async () => {
    open()
    fill("Question 1", "1. Who is the vine?\n2. What is fruit?\n3. What helps you?")
    await waitFor(() => expect(questions()).toEqual(["Who is the vine?", "What is fruit?", "What helps you?", "", ""]))

    await userEvent.click(screen.getByRole("button", { name: "Move question 3 up" }))
    expect(questions().slice(0, 3)).toEqual(["Who is the vine?", "What helps you?", "What is fruit?"])
    // The finger, or the keyboard, stays on the question it's moving.
    expect(screen.getByRole("button", { name: "Move question 2 up" })).toHaveFocus()

    await userEvent.click(screen.getByRole("button", { name: "Remove question 1" }))
    expect(questions().slice(0, 2)).toEqual(["What helps you?", "What is fruit?"])
    expect(field("Question 1")).toHaveFocus()
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(questions().slice(0, 3)).toEqual(["Who is the vine?", "What helps you?", "What is fruit?"])
  })
})

describe("when something goes wrong on the way", () => {
  it("finds what was typed after the tab was closed, and can start over", async () => {
    const { unmount } = open()
    fill("Title", "Salt and light")
    fill("Question 2", "Where is it dark around you?")
    unmount()
    closeTheTab()
    open()
    expect(screen.getByText(/Here's what you were writing on/)).toBeInTheDocument()
    expect(field("Title")).toHaveValue("Salt and light")
    expect(questions()[1]).toBe("Where is it dark around you?")

    await userEvent.click(screen.getByRole("button", { name: "Start over" }))
    await userEvent.click(await screen.findByRole("button", { name: "Start again" }))
    await waitFor(() => expect(field("Title")).toHaveValue(""))
  })

  it("makes one lesson when the first reply gets lost, not two", async () => {
    open()
    fill("Title", "Salt and light")
    fill("Passage", "Matthew 5:13-16")
    server.instead = ({ method }) => (method === "POST" ? "lost" : null)
    await save()
    expect(await screen.findByRole("alert")).toHaveTextContent("What you wrote is kept on this phone")
    server.instead = () => null
    await save()
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(new Set(server.sent.map(({ body }) => body.id)).size).toBe(1)
    // Saved, so the next lesson starts on an empty page.
    cleanup()
    open()
    expect(field("Title")).toHaveValue("")
  })

  it("asks before it lets go of what was typed", async () => {
    open()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fill("Title", "Salt and light")
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    await userEvent.click(await screen.findByRole("button", { name: "Keep writing" }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    await userEvent.click(await screen.findByRole("button", { name: "Leave" }))
    expect(onClose).toHaveBeenCalledTimes(2)
    cleanup()
    open()
    expect(screen.queryByText(/Here's what you were writing/)).toBeNull()
  })
})

describe("two leaders changing one lesson", () => {
  /** The other one saves first. */
  const theySave = (changes: Partial<Study>) => Object.assign(server.studies[0], changes, { updatedAt: "2026-12-26T08:30:00.000Z" })
  const dialog = () => screen.findByRole("alertdialog")

  it("sends only what this one changed", async () => {
    open(lesson())
    fill("Pray", "Jesus, keep us close.")
    await save("Save changes")
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(server.sent).toEqual([
      { method: "PATCH", url: `/api/admin/studies/${lesson().id}`, body: { prayer: "Jesus, keep us close.", updatedAt: lesson().updatedAt } },
    ])
  })

  it("keeps both when they changed different parts", async () => {
    open(lesson())
    theySave({ bigIdea: "Remain in him." })
    fill("Pray", "Jesus, keep us close.")
    await save("Save changes")
    expect(await dialog()).toHaveTextContent("They changed the big idea, and that stays. You changed the prayer.")
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Save mine too" }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(server.studies[0]).toMatchObject({ bigIdea: "Remain in him.", prayer: "Jesus, keep us close." })
  })

  it("shows what the other one wrote before it's replaced", async () => {
    open(lesson())
    theySave({ prayer: "Father, thank you for the vine." })
    fill("Pray", "Jesus, keep us close.")
    await save("Save changes")
    expect(await dialog()).toHaveTextContent("You both changed the prayer")
    expect(await dialog()).toHaveTextContent("Father, thank you for the vine.")
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Keep writing" }))
    expect(onSaved).not.toHaveBeenCalled()
    expect(server.studies[0].prayer).toBe("Father, thank you for the vine.")
    expect(field("Pray")).toHaveValue("Jesus, keep us close.")
  })

  it("doesn't mistake this one's own change for somebody else's when the reply got lost", async () => {
    open(lesson())
    fill("Pray", "Jesus, keep us close.")
    server.instead = ({ method }) => (method === "PATCH" ? "lost" : null)
    await save("Save changes")
    await screen.findByRole("alert")
    server.instead = () => null
    await save("Save changes")
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })
})
