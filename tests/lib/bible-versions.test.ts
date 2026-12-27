import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { bookBySlug, BOOKS } from "@/lib/bible/books"
import { FILES } from "@/lib/bible/chapter"
import { borrow, lentHere, readTheirPage, readTheirWords } from "@/lib/bible/publishers"
import { parseRef, refHref } from "@/lib/bible/refs"
import { openBook, readChapter } from "@/lib/bible/text"
import { inVersion, onYouVersion, OURS, PUBLISHED, VERSIONS } from "@/lib/bible/versions"
import { soundsOld, wordForWord } from "@/lib/bible/word-for-word"

const john = bookBySlug("john")!

describe("the Bibles that are in the app", () => {
  it.each(OURS.map(({ id }) => id))("%s has every book and chapter, and no verse without words where the others have them", async (id) => {
    let verses = 0
    for (const book of BOOKS) {
      const { chapters } = await openBook(book, id)
      expect(chapters, book.name).toHaveLength(book.chapters)
      for (const [i, { v }] of chapters.entries()) {
        expect(v.length, `${book.name} ${i + 1}`).toBe((await openBook(book)).chapters[i].v.length)
        for (const words of v) expect(words, `${book.name} ${i + 1}`).not.toMatch(/[[\]#<>]|\s\s|^\s|\s$/)
        verses += v.filter(Boolean).length
      }
    }
    expect(verses).toBeGreaterThan(31_000)
  })

  it("say what people know them by", async () => {
    const verse = async (id: (typeof OURS)[number]["id"], slug: string, chapter: number, n: number) => (await readChapter(bookBySlug(slug)!, chapter, id))!.verses.find((one) => one.n === n)!.text
    expect(await verse("kjv", "john", 3, 16)).toBe("For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.")
    expect(await verse("kjv", "psalms", 23, 1)).toBe("The LORD is my shepherd; I shall not want.")
    expect((await readChapter(bookBySlug("psalms")!, 23, "kjv"))!.title).toBe("A Psalm of David.")
    // In the oldest copies it isn't there, and the King James has it.
    expect((await readChapter(bookBySlug("matthew")!, 17))!.verses.some(({ n }) => n === 21)).toBe(false)
    expect(await verse("kjv", "matthew", 17, 21)).toContain("prayer and fasting")
  })

  it("are found by the words somebody remembers", async () => {
    const where = async (typed: string) => (await wordForWord(typed)).map(({ version, found }) => [version, ...found.map(({ ref }) => `${ref.book} ${ref.chapter}:${ref.verse}`)])
    expect(await where("thy word is a lamp unto my feet")).toEqual([["kjv", "PSA 119:105"]])
    expect(await where("Charity suffereth long")).toEqual([["kjv", "1CO 13:4"]])
    expect(await where("Thou shalt not steal")).toEqual([["kjv", "EXO 20:15", "MAT 19:18", "ROM 13:9"]])
    const [many] = await wordForWord("verily")
    expect(many.found).toHaveLength(10)
    expect(many.total).toBeGreaterThan(100)
    expect(await wordForWord("no such words at all")).toEqual([])
    expect(await wordForWord("the")).toEqual([])
    expect(["Honour thy father", "come unto me", "Ye are the light"].every(soundsOld)).toBe(true)
    expect(["Jesus of Nazareth", "honor your father", "yes", "Elizabeth"].some(soundsOld)).toBe(false)
  })

  it("have an address each, with the same verses marked", () => {
    expect(inVersion("/bible/john/3?v=16", "bsb")).toBe("/bible/john/3?v=16")
    expect(inVersion("/bible/john/3?v=16", "kjv")).toBe("/bible/john/3/kjv?v=16")
    expect(inVersion(refHref(parseRef("Jude")!), "niv")).toBe("/bible/jude/1/niv")
    expect(onYouVersion(parseRef("John 3:16-18")!, "nlt")).toBe("https://www.bible.com/bible/116/JHN.3.16-18.NLT")
  })

  it("are the only ones that public/sw.js may keep on a phone", () => {
    const [, kept] = /const CHAPTER = .*\(\?:\\\/\(([a-z|]+)\)\)\?\$\//.exec(readFileSync("public/sw.js", "utf8"))!
    expect(["bsb", ...kept.split("|")]).toEqual(OURS.map(({ id }) => id))
    for (const { id } of OURS) expect(FILES[id]).toMatch(new RegExp(`^${id}-\\d+$`))
    expect(new Set(VERSIONS.map(({ id }) => id)).size).toBe(VERSIONS.length)
    expect(VERSIONS.length).toBeGreaterThanOrEqual(8)
  })
})

/** The way YouVersion's own package writes a passage. */
const PAGE = `<div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>Now there was a Pharisee, a man named Nicodemus &amp; a ruler.<span class="yv-n f"><span class="fr">3:1 </span>A note</span> <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He came to Jesus at night and said, <span class="wj">“Rabbi,</span></div><div class="s1">You must be born again</div><div class="p">we know that you are a teacher.” <span class="yv-v" v="3"></span><span class="yv-vlbl">3</span>Jesus replied.</div></div>`
const PSALM = `<div><div class="d">A psalm of David.</div><div class="q1"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>The <span class="nd">Lord</span> is my shepherd,</div><div class="q2">I lack nothing.</div><div class="q1"><span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>He makes me lie down</div></div>`

describe("a publisher's words", () => {
  it("come out of its page as they are, without the notes and headings that aren't the Bible's", () => {
    expect(readTheirPage(PAGE, 3)).toEqual({
      number: 3,
      title: null,
      poem: false,
      verses: [
        { n: 1, text: "Now there was a Pharisee, a man named Nicodemus & a ruler.", starts: true },
        { n: 2, text: "He came to Jesus at night and said, “Rabbi, we know that you are a teacher.”", starts: false },
        { n: 3, text: "Jesus replied.", starts: false },
      ],
    })
    expect(readTheirPage(PSALM, 23)).toEqual({
      number: 23,
      title: "A psalm of David.",
      poem: true,
      verses: [
        { n: 1, text: "The Lord is my shepherd, I lack nothing.", starts: true },
        { n: 2, text: "He makes me lie down", starts: false },
      ],
    })
  })

  it("aren't shown when they came in a way we can't read: half a chapter is worse than a link", () => {
    for (const odd of ["", "<p>Not found</p>", PAGE.replace('v="1"', 'v="4"'), PAGE.replaceAll("yv-v", "verse")]) expect(() => readTheirPage(odd, 3), odd.slice(0, 40)).toThrow()
    expect(() => readTheirWords("There's no such chapter", 3, false)).toThrow()
  })

  it("come from Crossway as text with numbers in it", () => {
    expect(readTheirWords("  [1] Now there was a man of the Pharisees. [2] This man came to Jesus by night.\n\n[3] Jesus answered him,\n“Truly.”\n\n", 3, false).verses).toEqual([
      { n: 1, text: "Now there was a man of the Pharisees.", starts: true },
      { n: 2, text: "This man came to Jesus by night.", starts: false },
      { n: 3, text: "Jesus answered him, “Truly.”", starts: true },
    ])
    expect(readTheirWords("A Psalm of David.\n\n[1] The LORD is my shepherd; [2] He makes me", 23, true).title).toBe("A Psalm of David.")
  })
})

describe("borrowing from a publisher", () => {
  const asked: [url: string, headers: Record<string, string>][] = []
  let answer: (url: string) => Response
  beforeEach(() => {
    asked.length = 0
    answer = (url) => Response.json(url.includes("/passages/") ? { id: "JHN.3", content: PAGE, reference: "John 3" } : { title: "New International Version", copyright: "Holy Bible, NIV® Copyright © 2011 by Biblica, Inc.®" })
    vi.stubGlobal("fetch", vi.fn(async (url: string, { headers }: { headers: Record<string, string> }) => (asked.push([url, headers]), answer(url))))
    vi.spyOn(console, "error").mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("needs a key that the church has asked for. Without one there's only a link", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", "")
    vi.stubEnv("ESV_API_KEY", "")
    expect(lentHere()).toEqual([])
    expect(await borrow("niv", john, 3)).toBeNull()
    expect(asked).toEqual([])
    vi.stubEnv("ESV_API_KEY", "ours")
    expect(lentHere()).toEqual(["esv"])
    vi.stubEnv("YOUVERSION_APP_KEY", "ours too")
    expect(lentHere()).toEqual(PUBLISHED.filter(({ lent }) => lent).map(({ id }) => id))
  })

  it("asks YouVersion the way its own package does, says whose the words are, and doesn't ask again for everyone in the room", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T10:00:00Z") })
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    const lent = await borrow("niv", john, 3)
    expect(asked.map(([url]) => url).sort()).toEqual([
      "https://api.youversion.com/v1/bibles/111",
      "https://api.youversion.com/v1/bibles/111/passages/JHN.3?format=html&include_headings=false&include_notes=false",
    ])
    expect(asked[0][1]).toMatchObject({ "X-YVP-App-Key": "church-key" })
    expect(lent).toMatchObject({ rights: "Holy Bible, NIV® Copyright © 2011 by Biblica, Inc.®", site: { name: "YouVersion" } })
    for (let i = 0; i < 30; i++) await borrow("niv", john, 3)
    expect(asked).toHaveLength(2)
    // It isn't ours to keep.
    vi.setSystemTime(new Date("2026-12-27T10:11:00Z"))
    await borrow("niv", john, 3)
    expect(asked).toHaveLength(4)
  })

  it("asks Crossway for the ESV", async () => {
    vi.stubEnv("ESV_API_KEY", "church-key")
    answer = () => Response.json({ passages: ["[1] In the beginning was the Word. [2] He was in the beginning with God."] })
    const lent = await borrow("esv", john, 1)
    expect(asked[0][0]).toMatch(/^https:\/\/api\.esv\.org\/v3\/passage\/text\/\?q=John\+1&/)
    expect(asked[0][1]).toMatchObject({ Authorization: "Token church-key" })
    expect(lent!.rights).toContain("Crossway")
    expect(lent!.text.verses).toHaveLength(2)
  })

  it("has nothing when the licence isn't accepted, the words came without their owner's name, or there's no answer", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    answer = () => Response.json({ message: "Access denied for 1588" }, { status: 403 })
    expect(await borrow("amp", john, 4)).toBeNull()
    answer = (url) => Response.json(url.includes("/passages/") ? { content: PAGE } : { title: "AMP", copyright: "" })
    expect(await borrow("amp", john, 4)).toBeNull()
    answer = () => {
      throw new TypeError("fetch failed")
    }
    expect(await borrow("amp", john, 4)).toBeNull()
  })
})
