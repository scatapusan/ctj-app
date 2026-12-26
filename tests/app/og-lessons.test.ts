import { beforeEach, describe, expect, it, vi } from "vitest"

const findLesson = vi.hoisted(() => vi.fn())
vi.mock("@/lib/studies/public", () => ({ findLesson }))
vi.mock("@/lib/public-events", () => ({ getPublicEvent: vi.fn() }))

import { GET } from "@/app/og/route"

const draw = async (query: string) => {
  const response = await GET(new Request(`http://localhost/og${query}`))
  return { png: Buffer.from(await response.arrayBuffer()), kept: response.headers.get("cache-control") }
}
const lesson = (more: object = {}) => ({ lesson: { title: "The vine", passage: "John 15:1-11", bigIdea: "Stay close to Jesus.", ...more } })

describe("the picture a shared lesson shows", () => {
  beforeEach(() => findLesson.mockReset())

  it.each([
    ["one passage", {}],
    ["several, and no big idea", { passage: "Proverbs 13:20; 17:17; 27:6", bigIdea: null }],
    ["a book with one chapter", { passage: "Jude 3-5" }],
    ["a long title and a long idea", { title: "What to do when you're tempted ".repeat(4).trim(), bigIdea: "Stay close. ".repeat(30) }],
  ])("draws %s", async (_, more) => {
    findLesson.mockResolvedValue(lesson(more))
    const { png, kept } = await draw("?study=the-vine")
    expect(findLesson).toHaveBeenCalledWith("the-vine")
    // Its width and height, from the file's header.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect(kept).toMatch(/max-age=3600/)
  })

  it("is the Study page's own for a draft, and says nothing about it", async () => {
    findLesson.mockResolvedValue(null)
    const { png } = await draw("?study=still-a-draft")
    expect(png.equals((await draw("?study=")).png)).toBe(true)
    expect(png.equals((await draw("")).png)).toBe(false)
  })

  it("isn't kept when the database didn't answer", async () => {
    findLesson.mockResolvedValue(undefined)
    expect((await draw("?study=the-vine")).kept).toBe("no-store")
  })
})
