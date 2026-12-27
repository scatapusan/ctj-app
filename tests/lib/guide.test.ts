import { describe, expect, it } from "vitest"
import { type Block, parseGuide, readForThePastor, readForWhoeverLeads, readGuide, type Words } from "@/lib/guide"
import { HELP_LINES } from "@/lib/help-lines"
import { PLANS } from "@/lib/studies/plans"

const said = (words: Words) => words.map((part) => (typeof part === "string" ? part : "bold" in part ? part.bold : part.text)).join("")
const all = (blocks: Block[]) =>
  blocks.flatMap((block) => (block.kind === "heading" ? [block.text] : block.kind === "words" ? [said(block.words)] : block.kind === "table" ? [block.head, ...block.rows].flat().map(said) : block.items.map(said)))

describe("the leaders' guide in the app", () => {
  it("reads headings, paragraphs, lists, bold words and links", () => {
    expect(
      parseGuide(`# The guide

Tap **Door**.

- [Before](#before)

## Before you're there

Two lines of
one paragraph.

### At the door

1. Open **Door**.
2. Smile.

- See [the site](https://example.com).`),
    ).toEqual({
      title: "The guide",
      intro: [{ kind: "words", words: ["Tap ", { bold: "Door" }, "."] }],
      sections: [
        {
          id: "before-youre-there",
          title: "Before you're there",
          blocks: [
            { kind: "words", words: ["Two lines of one paragraph."] },
            { kind: "heading", id: "at-the-door", text: "At the door" },
            { kind: "list", ordered: true, items: [["Open ", { bold: "Door" }, "."], ["Smile."]] },
            { kind: "list", ordered: false, items: [["See ", { text: "the site", href: "https://example.com" }, "."]] },
          ],
        },
      ],
    })
  })

  it("reads a table too, for the pastor's page", async () => {
    const { sections } = parseGuide(`# For the pastor

## Where churches differ

| Question | Where |
|---|---|
| Can I be **sure**? | [John 15](/bible/john/15) |`)
    expect(sections[0].blocks).toEqual([
      { kind: "table", head: [["Question"], ["Where"]], rows: [[["Can I be ", { bold: "sure" }, "?"], [{ text: "John 15", href: "/bible/john/15" }]]] },
    ])
    const real = await readForThePastor()
    const table = real.sections.flatMap(({ blocks }) => blocks).find((block) => block.kind === "table")!
    expect(table.kind === "table" && table.rows.length).toBeGreaterThan(10)
    expect(table.kind === "table" && table.rows.every((row) => row.length === 3)).toBe(true)
  })

  it("has the parts for whoever leads without being a leader here, and nothing in them that only leaders have", async () => {
    const sections = await readForWhoeverLeads()
    expect(sections.map(({ title }) => title)).toEqual(["Meeting with one person", "Leading a lesson for the first time", "If someone tells you something serious"])
    const words = sections.flatMap(({ blocks }) => all(blocks)).join("\n")
    expect(words).not.toMatch(/under More|\bHome\b|Admin tools|\bRecords\b/)
    // Its links stay on that page.
    const ids = [...sections.map(({ id }) => id), ...sections.flatMap(({ blocks }) => blocks.flatMap((block) => (block.kind === "heading" ? [block.id] : [])))]
    const links = sections.flatMap(({ blocks }) => JSON.stringify(blocks).match(/"href":"#[^"]+/g) ?? []).map((link) => link.slice(9))
    for (const link of links) expect(ids).toContain(link)
  })

  it("has every part that another part links to", async () => {
    const { intro, sections } = await readGuide()
    const blocks = [...intro, ...sections.flatMap((section) => section.blocks)]
    const words = blocks.flatMap((block) => (block.kind === "list" ? block.items.flat() : block.kind === "words" ? block.words : []))
    const links = words.flatMap((part) => (typeof part === "object" && "href" in part && part.href.startsWith("#") ? [part.href.slice(1)] : []))
    const ids = [...sections.map(({ id }) => id), ...blocks.flatMap((block) => (block.kind === "heading" ? [block.id] : []))]
    expect(links.length).toBeGreaterThan(1)
    for (const link of links) expect(ids).toContain(link)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("shows the real one whole, with nothing left the way it was typed", async () => {
    const [guide, pastor] = await Promise.all([readGuide(), readForThePastor()])
    expect(guide.title).toBe("The leaders' guide")
    expect(guide.sections.length).toBeGreaterThan(5)
    for (const { title: name, blocks } of [{ title: "the start", blocks: guide.intro }, ...guide.sections, { title: "the pastor's", blocks: pastor.intro }, ...pastor.sections]) {
      const lines = all(blocks)
      expect(lines.length, name).toBeGreaterThan(0)
      // Stars, hashes, backticks, brackets, bars, or a dash at the start of a line.
      for (const line of lines) expect(line, name).not.toMatch(/\*\*|^#|`|\]\(|^\||^- /)
    }
  })
})

describe("where to get help", () => {
  const numbers = HELP_LINES.flatMap(({ lines }) => lines.map((line) => line.number))

  it("is the same in the guide as under every lesson", async () => {
    const section = (await readGuide()).sections.find(({ id }) => id === "if-someone-tells-you-something-serious")!
    const bold = section.blocks.flatMap((block) => (block.kind === "list" ? block.items.flat() : [])).flatMap((part) => (typeof part === "object" && "bold" in part ? [part.bold] : []))
    expect(bold.filter((text) => /^[\d ]+$/.test(text)).sort()).toEqual([...numbers].sort())
  })

  it("has no other number anywhere in the reading plans", () => {
    const said = PLANS.flatMap(({ about, days }) => [about, ...days.map(({ note }) => note ?? "")]).join(" ")
    const named = [...said.matchAll(/\bcall (0\d{3} \d{3} \d{4}|\d{3,4})\b/g)].map(([, number]) => number)
    expect(named.length).toBeGreaterThan(1)
    for (const number of named) expect(numbers).toContain(number)
  })
})
