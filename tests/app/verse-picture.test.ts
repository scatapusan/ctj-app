import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { LOOKS } from "@/app/verse/looks"
import { GET } from "@/app/verse/route"
import { LINE, measureWith, setType } from "@/app/verse/set-type"
import { asQuote } from "@/lib/bible/quote"
import { readPassages } from "@/lib/bible/text"
import { DAILY_VERSES } from "@/lib/studies/daily-verse"

const draw = async (query: string) => {
  const response = await GET(new Request(`http://localhost/verse?${query}`))
  return { response, bytes: Buffer.from(await response.arrayBuffer()) }
}

/** Width and height, read from a PNG's header. */
const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

const measure = measureWith(readFileSync("app/fonts/Gabarito-Black.ttf"))
const wordsOf = async (ref: string) => asQuote((await readPassages(ref))!.flatMap(({ parts }) => parts))

describe("a verse as a picture", () => {
  it("is tall for a story and square for a post, and each look is another picture", async () => {
    const story = await draw("ref=John+3:16&shape=story")
    expect(story.response.headers.get("content-type")).toBe("image/png")
    expect(story.response.headers.get("cache-control")).toMatch(/max-age=31536000/)
    expect(sizeOf(story.bytes)).toEqual([1080, 1920])
    const posts = await Promise.all(LOOKS.map((_, look) => draw(`ref=John+3:16&shape=square&look=${look}`)))
    for (const post of posts) expect(sizeOf(post.bytes)).toEqual([1080, 1080])
    expect(new Set(posts.map((post) => post.bytes.toString("base64"))).size).toBe(5)
  })

  it("is in the Bible they chose it in, if that one is free for everyone", async () => {
    const [bsb, kjv] = await Promise.all([draw("ref=John+3:16&shape=square"), draw("ref=John+3:16&shape=square&in=kjv")])
    expect(kjv.response.headers.get("content-type")).toBe("image/png")
    expect(kjv.bytes.equals(bsb.bytes)).toBe(false)
    for (const other of ["niv", "esv", "mbb", "nope"]) expect((await draw(`ref=John+3:16&in=${other}`)).response.status, other).toBe(404)
  })

  it("only ever has our Bible's words on it, never anything from the address", async () => {
    const [clean, dressedUp] = await Promise.all([
      draw("ref=John+3:16&shape=square"),
      draw("ref=jn+3.16&shape=square&look=no&text=Send+money+to&title=<b>CTJCC</b>"),
    ])
    expect(dressedUp.bytes.equals(clean.bytes)).toBe(true)
    for (const ref of ["Send money to 0917 000 0000", "John 3:16 Send money", "<svg onload=alert(1)>"]) {
      const { response, bytes } = await draw(new URLSearchParams({ ref }).toString())
      expect(response.status, ref).toBe(404)
      expect(bytes.toString()).not.toContain("money")
    }
  })

  it("says so when there's no such verse, or too much to read", async () => {
    expect((await draw("ref=John+3:99")).response.status).toBe(404)
    expect((await draw("")).response.status).toBe(404)
    expect((await draw(`ref=${"John 3:16;".repeat(500)}`)).response.status).toBe(404)
    expect((await draw("ref=Psalm+119")).response.status).toBe(400)
  })
})

describe("setting the type", () => {
  it("never lets a word go over the edge or go missing, whatever the verse", async () => {
    // The shortest there is, the longest there is, long names, and the ones people share the most.
    for (const ref of ["John 11:35", "Esther 8:9", "Isaiah 8:1", "Daniel 5:25", "John 3:13", ...DAILY_VERSES]) {
      const text = await wordsOf(ref)
      for (const box of [
        { width: 912, height: 970, largest: 300 },
        { width: 760, height: 600, largest: 200 },
      ]) {
        const { size, lines } = setType(text, measure, box)
        expect(lines.join(" ").replaceAll("— ", "—"), ref).toBe(text.replaceAll("— ", "—"))
        expect(lines.length * size * LINE, ref).toBeLessThanOrEqual(box.height)
        for (const line of lines) expect(measure(line) * size, `${ref}: ${line}`).toBeLessThanOrEqual(box.width)
        // Under this it can't be read on a phone.
        expect(size, ref).toBeGreaterThan(40)
      }
    }
  })

  it("fills the picture when there's little to say", async () => {
    expect(setType(await wordsOf("John 11:35"), measure, { width: 912, height: 970, largest: 300 })).toEqual({ size: 300, lines: ["Jesus", "wept."] })
  })
})
