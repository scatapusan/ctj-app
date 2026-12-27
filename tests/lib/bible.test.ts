import { describe, expect, it } from "vitest"
import { BOOKS, bookByCode, findBook } from "@/lib/bible/books"
import { formatRef, formatRefs, parseRef, parseRefs, refHref } from "@/lib/bible/refs"
import { onYouVersion } from "@/lib/bible/versions"
import { readChapter, readPassage } from "@/lib/bible/text"

describe("finding a passage", () => {
  it("reads it however it's typed", () => {
    for (const [typed, meant] of [
      ["John 15:1-8", "John 15:1-8"],
      ["jn 3.16", "John 3:16"],
      ["John 3 : 16 – 18", "John 3:16-18"],
      ["Psalms 23", "Psalm 23"],
      ["Ps. 119:105", "Psalm 119:105"],
      ["1 Cor 13", "1 Corinthians 13"],
      ["I Corinthians 13:4-7", "1 Corinthians 13:4-7"],
      ["first john 1:9", "1 John 1:9"],
      ["1jn 1:9", "1 John 1:9"],
      ["Mark 5:21-6:6", "Mark 5:21-6:6"],
      ["Mark 1-2", "Mark 1-2"],
      ["Jude 3", "Jude 3"],
      ["Jude", "Jude"],
      ["Song of Songs 2:4", "Song of Solomon 2:4"],
      ["Juan 3:16", "John 3:16"],
      ["1 Juan 1:9", "1 John 1:9"],
      ["Awit 23", "Psalm 23"],
      ["Mga Kawikaan 3:5-6", "Proverbs 3:5-6"],
      ["1 Corinto 13", "1 Corinthians 13"],
      ["Santiago 1:5", "James 1:5"],
    ]) {
      const ref = parseRef(typed)
      expect(ref && formatRef(ref), typed).toBe(meant)
    }
  })

  it("reads several at once", () => {
    expect(formatRefs(parseRefs("Prov 13:20; 17:17; 27:17")!)).toBe("Proverbs 13:20; 17:17; 27:17")
    expect(parseRefs("Psalm 139:1-6, 13-16")!.map(formatRef)).toEqual(["Psalm 139:1-6", "Psalm 139:13-16"])
    expect(parseRefs("Mark 1; Luke 2:1-7")!.map(formatRef)).toEqual(["Mark 1", "Luke 2:1-7"])
  })

  it("says so when it isn't one", () => {
    for (const typed of ["", "hello", "John", "Hezekiah 3:1", "John 22", "John 3:18-16", "John 3:0", "John 3:16b", "Mark 1:2-x"].filter((one) => one !== "John")) {
      expect(parseRef(typed), typed).toBeNull()
    }
  })

  it("links to where it can be read", () => {
    expect(refHref(parseRef("1 Cor 13:4-7")!)).toBe("/bible/1-corinthians/13?v=4-7")
    expect(refHref(parseRef("John 3:16")!)).toBe("/bible/john/3?v=16")
    expect(refHref(parseRef("Psalm 23")!)).toBe("/bible/psalms/23")
    expect(refHref(parseRef("Mark 5:21-6:6")!)).toBe("/bible/mark/5?v=21-end")
    expect(onYouVersion(parseRef("John 3:16-18")!, "niv")).toBe("https://www.bible.com/bible/111/JHN.3.16-18.NIV")
    expect(onYouVersion(parseRef("John 3")!, "mbb")).toBe("https://www.bible.com/bible/144/JHN.3.MBB05")
  })
})

describe("the text", () => {
  it("has every book, with the chapters it should have", async () => {
    expect(BOOKS).toHaveLength(66)
    for (const book of BOOKS) {
      expect((await readChapter(book, book.chapters))?.verses.length, book.name).toBeGreaterThan(0)
      expect(await readChapter(book, book.chapters + 1), book.name).toBeNull()
      expect(findBook(book.name)).toBe(book)
    }
  })

  it("reads a stretch, and only that", async () => {
    const [john] = (await readPassage(parseRef("John 3:16-17")!))!
    expect(john.verses.map((verse) => verse.n)).toEqual([16, 17])
    expect(john.verses[0].text).toMatch(/^For God so loved the world/)
    const parts = (await readPassage(parseRef("Mark 5:42-6:2")!))!
    expect(parts.map((part) => [part.number, part.verses.map((verse) => verse.n)])).toEqual([[5, [42, 43]], [6, [1, 2]]])
  })

  it("keeps a psalm's heading apart from its first line", async () => {
    const psalm = (await readChapter(bookByCode("PSA"), 23))!
    expect(psalm).toMatchObject({ title: "A Psalm of David.", poem: true })
    expect(psalm.verses[0].text).toBe("The LORD is my shepherd; I shall not want.")
  })

  it("skips a verse the oldest manuscripts don't have, and keeps the numbers", async () => {
    const chapter = (await readChapter(bookByCode("MAT"), 17))!
    const numbers = chapter.verses.map((verse) => verse.n)
    expect(numbers).toContain(20)
    expect(numbers).not.toContain(21)
    expect(numbers).toContain(22)
  })

  it("doesn't invent verses", async () => {
    expect(await readPassage(parseRef("John 3:99")!)).toBeNull()
    expect(await readPassage(parseRef("John 3:30-99")!)).toBeNull()
  })
})
