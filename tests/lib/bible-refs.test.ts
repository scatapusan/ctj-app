import { describe, expect, it } from "vitest"
import { BOOKS, bookByCode, findBook } from "@/lib/bible/books"
import { asMessage, asQuote } from "@/lib/bible/quote"
import { chapterBeside, formatRef, formatVerses, isMarked, parseRef, parseRefs, refHref, refsHref, stretches, wholeChapter } from "@/lib/bible/refs"
import { readPassages } from "@/lib/bible/text"

const chapter = (code: string, number: number) => wholeChapter(bookByCode(code), number)
const partsOf = async (typed: string) => (await readPassages(typed))!.flatMap(({ parts }) => parts)

describe("from one chapter to another", () => {
  it("goes on into the next book, and stops at both ends", () => {
    expect(formatRef(chapterBeside(chapter("JHN", 3), 1)!)).toBe("John 4")
    expect(formatRef(chapterBeside(chapter("GEN", 50), 1)!)).toBe("Exodus 1")
    expect(formatRef(chapterBeside(chapter("MAT", 1), -1)!)).toBe("Malachi 4")
    expect(formatRef(chapterBeside(chapter("REV", 1), -1)!)).toBe("Jude")
    expect(chapterBeside(chapter("GEN", 1), -1)).toBeNull()
    expect(chapterBeside(chapter("REV", 22), 1)).toBeNull()
  })

  it("passes through every chapter there is, once", () => {
    const seen = new Set<string>()
    for (let at: ReturnType<typeof chapterBeside> = chapter("GEN", 1); at; at = chapterBeside(at, 1)) seen.add(refHref(at))
    expect(seen.size).toBe(BOOKS.reduce((sum, book) => sum + book.chapters, 0))
  })
})

describe("verses somebody picks", () => {
  const picked = (...verses: number[]) => stretches(chapter("JHN", 3), verses)

  it("are written the way people write them, in whatever order they were tapped", () => {
    expect(formatVerses(picked(16))).toBe("John 3:16")
    expect(formatVerses(picked(18, 16, 17))).toBe("John 3:16-18")
    expect(formatVerses(picked(21, 16, 17))).toBe("John 3:16-17, 21")
    expect(formatVerses(stretches(chapter("JUD", 1), [24, 25]))).toBe("Jude 24-25")
  })

  it("can be linked to, and read back the same", () => {
    const refs = picked(16, 17, 21)
    expect(refsHref(refs)).toBe("/bible/john/3?v=16-17,21")
    const typed = parseRefs(formatVerses(refs))!
    expect(typed).toEqual(refs)
    // Another chapter can't be marked on the same page.
    expect(refsHref(parseRefs("Proverbs 13:20; 17:17")!)).toBe("/bible/proverbs/13?v=20")
  })
})

describe("what a link marks", () => {
  const marked = (v: string) => Array.from({ length: 40 }, (_, i) => i + 1).filter((n) => isMarked(v, n))

  it("is one verse, a stretch, the rest of the chapter, or several", () => {
    expect(marked("16")).toEqual([16])
    expect(marked("16-18")).toEqual([16, 17, 18])
    expect(marked("38-end")).toEqual([38, 39, 40])
    expect(marked("1-2,13")).toEqual([1, 2, 13])
  })

  it("is nothing when it makes no sense", () => {
    for (const v of ["", "x", "16-x", "-3", "18-16", "1e1", "<b>16</b>"]) expect(marked(v), v).toEqual([])
  })
})

describe("what people type on a phone", () => {
  it("may have no colon, which is one screen further on the keyboard", () => {
    for (const [typed, meant] of [
      ["john 3 16", "John 3:16"],
      ["1 cor 13 4-7", "1 Corinthians 13:4-7"],
      ["psalm 23", "Psalm 23"],
      ["1 john 4", "1 John 4"],
    ]) {
      expect(formatRef(parseRef(typed)!), typed).toBe(meant)
    }
  })

  it("is a book when it's only a name", () => {
    expect(findBook("Juan")?.name).toBe("John")
    expect(findBook("first peter")?.name).toBe("1 Peter")
    expect(findBook("love")).toBeNull()
  })
})

describe("a verse on its own", () => {
  it("has both quote marks when a speech goes on after it, or began before it", async () => {
    expect(asQuote(await partsOf("John 14:6"))).toBe(
      "Jesus answered, “I am the way and the truth and the life. No one comes to the Father except through Me.”",
    )
    expect(asQuote(await partsOf("Matthew 17:20"))).toMatch(/^“Because you have so little faith,” He answered\. “For truly .*you\.”$/)
  })

  it("has none when all of it is one person speaking", async () => {
    // Opens in verse 28 and closes in 30.
    expect(asQuote(await partsOf("Matthew 11:28"))).toBe("Come to Me, all you who are weary and burdened, and I will give you rest.")
    expect(asQuote(await partsOf("Numbers 6:24-26"))).toMatch(/^May the LORD bless you and keep you;.*peace\.$/)
  })

  it("never has half a pair, whichever verse it is", async () => {
    for (const { verses, ...chapter } of (await partsOf("John 11-16")).concat(await partsOf("Jeremiah 2"))) {
      for (const verse of verses) {
        const words = asQuote([{ ...chapter, verses: [verse] }])
        const marks = words.match(/[“”]/g) ?? []
        expect(marks.join(""), words).toBe("“”".repeat(marks.length / 2))
      }
    }
  })

  it("says so when verses in between were left out", async () => {
    const words = asQuote(await partsOf("Philippians 4:4, 6"))
    expect(words).toMatch(/^Rejoice in the Lord always.* … Be anxious for nothing/)
    // But not from one chapter into the next.
    expect(asQuote(await partsOf("Mark 5:43-6:1"))).not.toContain("…")
  })

  it("is ready to paste, with one pair of marks around it", async () => {
    expect(asMessage(await partsOf("Psalm 23:1"), "Psalm 23:1")).toBe('"The LORD is my shepherd; I shall not want." Psalm 23:1 (BSB)')
    expect(asMessage(await partsOf("John 20:29"), "John 20:29")).toMatch(/^Jesus said to him, “Because .*believed\.” John 20:29 \(BSB\)$/)
  })
})
