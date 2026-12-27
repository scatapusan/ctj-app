// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import AllReadyLessonsPage from "@/app/admin/(dashboard)/studies/ready/all/page"
import { OpenOnPaper } from "@/components/admin/open-on-paper"
import { Button } from "@/components/ui/button"
import { TOPICS } from "@/lib/bible/topics"
import { STARTERS } from "@/lib/studies/starters"

/** What a page looks like once somebody prints it. */

afterEach(cleanup)

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8")
const sources = ["app", "components"].flatMap((folder) =>
  readdirSync(join(process.cwd(), folder), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(tsx|css)$/.test(file))
    .map((file) => `${folder}/${file}`),
)

describe("on paper", () => {
  it("every page has a margin that a printer can keep to, and only a poster goes to the edge", () => {
    const margin = Number(read("app/globals.css").match(/@page \{[^}]*margin: (\d+)mm;/)?.[1])
    expect(margin).toBeGreaterThanOrEqual(14)
    expect(margin).toBeLessThanOrEqual(18)
    expect(sources.filter((file) => read(file).includes("@page"))).toEqual(["app/globals.css", "components/admin/events/poster.tsx"])
    expect(read("components/admin/events/poster.tsx")).toContain("@page{margin:0}")
  })

  it("no button is printed", () => {
    render(
      <>
        <Button>Delete</Button>
        <Button asChild>
          <a href="/lead">Lead it</a>
        </Button>
      </>,
    )
    expect(screen.getByRole("button")).toHaveClass("print:hidden")
    expect(screen.getByRole("link")).toHaveClass("print:hidden")
  })

  it("a pastor can tick each ready-made lesson, or write what should change, and reads what leaders are told", async () => {
    render(await AllReadyLessonsPage())
    const boxes = screen.getAllByText("Good as it is").map((tick) => tick.parentElement!.textContent)
    // Its name is in the box too, which can end up on a page of its own.
    expect(boxes).toEqual(STARTERS.map(({ title }) => `${title} Good as it is Change this:`))
    expect(screen.getByRole("heading", { name: "If someone tells you something serious" })).toBeInTheDocument()
    // And what comes first in the Bible search, all of it.
    const search = screen.getByRole("heading", { name: "What comes first in the Bible search" }).parentElement!
    expect(within(search).getAllByRole("listitem")).toHaveLength(TOPICS.length)
    expect(search).toHaveTextContent(/Love: 1 Corinthians 13:4, John 3:16/)
    expect(search).toHaveTextContent(/God's will: Romans 12:2/)
  })

  it("the guide is all there, and folded again afterwards", () => {
    render(
      <main>
        <OpenOnPaper />
        <details>
          <summary>Fellowships</summary>
          <p>The door</p>
        </details>
        <details open>
          <summary>Lifelines</summary>
          <p>We met</p>
        </details>
      </main>,
    )
    const [folded, open] = document.querySelectorAll("details")
    window.dispatchEvent(new Event("beforeprint"))
    expect(folded.open).toBe(true)
    window.dispatchEvent(new Event("afterprint"))
    expect(folded.open).toBe(false)
    expect(open.open).toBe(true)
  })
})
