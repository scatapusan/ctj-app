import { describe, expect, it } from "vitest"
import { type Block, parseGuide, readGuide, type Words } from "@/lib/guide"

const said = (words: Words) => words.map((part) => (typeof part === "string" ? part : "bold" in part ? part.bold : part.text)).join("")
const all = (blocks: Block[]) =>
  blocks.flatMap((block) => (block.kind === "heading" ? [block.text] : block.kind === "words" ? [said(block.words)] : block.items.map(said)))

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
            { kind: "heading", text: "At the door" },
            { kind: "list", ordered: true, items: [["Open ", { bold: "Door" }, "."], ["Smile."]] },
            { kind: "list", ordered: false, items: [["See ", { text: "the site", href: "https://example.com" }, "."]] },
          ],
        },
      ],
    })
  })

  it("shows the real one whole, with nothing left the way it was typed", async () => {
    const { title, intro, sections } = await readGuide()
    expect(title).toBe("The leaders' guide")
    expect(sections.length).toBeGreaterThan(5)
    for (const { title: name, blocks } of [{ title: "the start", blocks: intro }, ...sections]) {
      const lines = all(blocks)
      expect(lines.length, name).toBeGreaterThan(0)
      // Stars, hashes, backticks, brackets, bars, or a dash at the start of a line.
      for (const line of lines) expect(line, name).not.toMatch(/\*\*|^#|`|\]\(|^\||^- /)
    }
  })
})
