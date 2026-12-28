import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { bookBySlug, BOOKS } from "@/lib/bible/books"
import { FILES } from "@/lib/bible/chapter"
import { borrow, lentHere, mayUseAgainFor, readTheirPage, readTheirWords } from "@/lib/bible/publishers"
import { parseRef, refHref } from "@/lib/bible/refs"
import { openBook, readChapter } from "@/lib/bible/text"
import { versionNamedIn } from "@/lib/bible/version-named"
import { inVersion, onYouVersion, OURS, VERSIONS } from "@/lib/bible/versions"
import { soundsOld, wordForWord } from "@/lib/bible/word-for-word"

const john = bookBySlug("john")!

describe("the Bibles that are in the app", () => {
  it.each(OURS.map(({ id }) => id))("%s has every book and chapter, and no verse without words where the others have them", async (id) => {
    let verses = 0
    for (const book of BOOKS) {
      const { chapters } = await openBook(book, id)
      expect(chapters, book.name).toHaveLength(book.chapters)
      for (const [i, { v, w = {} }] of chapters.entries()) {
        const at = `${book.name} ${i + 1}`
        // The Tagalog one says 3 John 14 in two verses, begins Revelation 13 one verse sooner, and has 2 Corinthians 13:12 and 13 in one.
        const another = id === "asnd" ? { "3 John 1": 1, "Revelation 12": 1, "2 Corinthians 13": -1 }[at] : undefined
        expect(v.length, at).toBe((await openBook(book)).chapters[i].v.length + (another ?? 0))
        for (const words of v) expect(words, at).not.toMatch(/[#<>\\ʼ]|\s\s|^\s|\s$|\s[,.;:!?”)\]]|[“‘([]\s/)
        verses += v.filter(Boolean).length + Object.entries(w).reduce((sum, [from, to]) => sum + to - Number(from), 0)
      }
    }
    expect(verses).toBeGreaterThan(31_000)
  })

  it("tell a verse that isn't in every old copy in [brackets], in Tagalog", async () => {
    const words = async (slug: string, chapter: number) => (await readChapter(bookBySlug(slug)!, chapter, "asnd"))!.verses
    const matthew = await words("matthew", 17)
    expect(matthew.find(({ n }) => n === 20)!.text).toMatch(/magagawa\.$/)
    expect(matthew.find(({ n }) => n === 21)!.text).toMatch(/^\[Ngunit ang ganoong uri ng demonyo .*\]”$/)
    let open = 0
    for (const book of BOOKS) {
      for (const { v } of (await openBook(book, "asnd")).chapters) for (const mark of v.join(" ").match(/[[\]]/g) ?? []) expect((open += mark === "[" ? 1 : -1), book.name).toBeOneOf([0, 1])
    }
    expect(open).toBe(0)
  })

  it("say what people know them by", async () => {
    const verse = async (id: (typeof OURS)[number]["id"], slug: string, chapter: number, n: number) => (await readChapter(bookBySlug(slug)!, chapter, id))!.verses.find((one) => one.n === n)!.text
    expect(await verse("kjv", "john", 3, 16)).toBe("For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.")
    expect(await verse("kjv", "psalms", 23, 1)).toBe("The LORD is my shepherd; I shall not want.")
    expect((await readChapter(bookBySlug("psalms")!, 23, "kjv"))!.title).toBe("A Psalm of David.")
    // In the oldest copies it isn't there, and the King James has it.
    expect((await readChapter(bookBySlug("matthew")!, 17))!.verses.some(({ n }) => n === 21)).toBe(false)
    expect(await verse("kjv", "matthew", 17, 21)).toContain("prayer and fasting")

    expect(await verse("asnd", "john", 3, 16)).toBe("“Ganito kamahal ng Diyos ang sanlibutan: Ibinigay niya ang kanyang kaisa-isang Anak, upang ang sinumang sumasampalataya sa kanya ay hindi mapahamak, kundi magkaroon ng buhay na walang hanggan.")
    // His name is in capitals, the way the English ones have it.
    expect(await verse("asnd", "psalms", 23, 1)).toBe("Ang PANGINOON ang aking pastol, hindi ako magkukulang ng anuman.")
    expect(await verse("asnd", "psalms", 110, 1)).toContain("Sinabi ng PANGINOON sa aking Panginoon")
    expect((await readChapter(bookBySlug("psalms")!, 23, "asnd"))!.title).toBe("Awit na isinulat ni David.")
  })

  it("are found by the words somebody remembers", async () => {
    const where = async (typed: string) => (await wordForWord(typed)).map(({ version, verses }) => [version, ...verses.map(({ ref }) => `${ref.book} ${ref.chapter}:${ref.verse}`)])
    expect(await where("thy word is a lamp unto my feet")).toEqual([["kjv", "PSA 119:105"]])
    expect(await where("Charity suffereth long")).toEqual([["kjv", "1CO 13:4"]])
    expect(await where("Thou shalt not steal")).toEqual([["kjv", "EXO 20:15", "MAT 19:18", "ROM 13:9"]])
    const [many] = await wordForWord("verily")
    expect(many.verses.length).toBeGreaterThan(100)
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

/** In front of a verse: what says its number, and what shows it. */
const at = (n: number, shown: number | string = n) => `<span class="yv-v" v="${n}"></span><span class="yv-vlbl">${shown}</span>`
/** A chapter with this many verses. */
const whole = (verses: number) => `<div class="p">${Array.from({ length: verses }, (_, i) => `${at(i + 1)}Verse ${i + 1}. `).join("")}</div>`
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
        { n: 1, text: "The LORD is my shepherd, I lack nothing.", starts: true },
        { n: 2, text: "He makes me lie down", starts: false },
      ],
    })
  })

  it.each([
    ["the cells of a table beside each other", `<table><tr><td>${at(1)}The people of Parosh</td><td>2,172</td></tr><tr><td>${at(2)}of Arah</td><td>775</td></tr></table>`, ["The people of Parosh 2,172", "of Arah 775"]],
    ["headings and Hebrew letters nowhere", `<div class="qa">Aleph</div><div class="q1">${at(1)}Blessed are those</div><div class="yv-h s1">Beth</div><div class="q1">${at(2)}How can a young person</div>`, ["Blessed are those", "How can a young person"]],
    ["other numbers for the same verse nowhere", `<div class="p">${at(1)}<span class="va">(4)</span>One. ${at(2)}<span class="vp">2a</span>Two.</div>`, ["One.", "Two."]],
    ["what's sung at the end with the last verse", `<div class="q1">${at(1)}One.</div><div class="q1">${at(2)}Two.</div><div class="d">For the director of music.</div>`, ["One.", "Two. For the director of music."]],
    ["no verse where there are no words for it", `<div class="p">${at(1)}One. ${at(2)}<span class="yv-n f">Some manuscripts</span> ${at(3)}Three.</div>`, ["One.", "Three."]],
    ["the Name in capitals", `<div class="p">${at(1)}The <span class="nd">Lord</span>’s word. ${at(2)}Two.</div>`, ["The LORD’s word.", "Two."]],
  ])("have %s", (_, html, words) => {
    const { title, verses } = readTheirPage(`<div>${html}</div>`, 3)
    expect(verses.map(({ text }) => text)).toEqual(words)
    expect(title).toBeNull()
  })

  it("keep the number of two verses that are told as one", () => {
    const told = readTheirPage(`<div class="p">${at(1)}One. ${at(2, "2-3")}Two and three. ${at(4)}Four.</div>`, 3)
    expect(told.verses.map(({ n, to, text }) => [n, to, text])).toEqual([[1, undefined, "One."], [2, 3, "Two and three."], [4, undefined, "Four."]])
    expect(readTheirPage(PAGE.replace('v="2"', 'v="2-3"').replace('v="3"', 'v="4"'), 3).verses.map(({ n, to }) => [n, to])).toEqual([[1, undefined], [2, 3], [4, undefined]])
    expect(() => readTheirPage(PAGE.replace('v="2"', 'v="2-3"'), 3)).toThrow()
  })

  it("aren't shown when they came in a way we can't read: half a chapter is worse than a link", () => {
    for (const odd of ["", "<p>Not found</p>", PAGE.replace('v="1"', 'v="4"'), PAGE.replaceAll("yv-v", "verse")]) expect(() => readTheirPage(odd, 3), odd.slice(0, 40)).toThrow()
    expect(() => readTheirWords("There's no such chapter", 3, false)).toThrow()
  })

  it("are asked for once when a whole group opens the same chapter at the same moment", async () => {
    vi.stubEnv("ESV_API_KEY", "church-key")
    const words = Array.from({ length: 25 }, (_, i) => `[${i + 1}] Verse ${i + 1}.`).join(" ")
    const asked = vi.fn(async (_url: string) => Response.json({ passages: [words] }))
    vi.stubGlobal("fetch", asked)
    // Jude is too short to be remembered, so what comes later asks again.
    const jude = bookBySlug("jude")!
    const all = await Promise.all(Array.from({ length: 30 }, () => borrow("esv", jude, 1)))
    expect(all.map((lent) => lent?.text.verses.length)).toEqual(Array(30).fill(25))
    expect(asked).toHaveBeenCalledTimes(1)
    await borrow("esv", jude, 1)
    expect(asked).toHaveBeenCalledTimes(2)
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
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

describe("a Bible that somebody names in the search box", () => {
  it.each([
    ["niv", "niv", ""], ["NIV Bible", "niv", ""], ["new international version", "niv", ""], ["King James", "kjv", ""], ["the king james version", "kjv", ""], ["new king james version", "nkjv", ""],
    ["tagalog", "asnd", ""], ["tagalog bible", "asnd", ""], ["filipino bible", "asnd", ""], ["Magandang Balita", "mbb", ""], ["Magandang Balita Biblia", "mbb", ""], ["ASND", "asnd", ""], ["amplified", "amp", ""],
    ["bible tagalog", "asnd", ""], ["Bible in Tagalog", "asnd", ""], ["bible niv", "niv", ""], ["holy bible kjv", "kjv", ""], ["the holy bible new king james version", "nkjv", ""], ["bible verses about love niv", "niv", "bible verses about love"],
    ["John 3:16 NIV", "niv", "John 3:16"], ["john 3:16 (kjv)", "kjv", "john 3:16"], ["Juan 3:16 sa Tagalog", "asnd", "Juan 3:16"], ["kjv john 3:16", "kjv", "john 3:16"], ["psalm 23 king james", "kjv", "psalm 23"],
    ["holy ghost kjv", "kjv", "holy ghost"], ["love is patient in the NLT", "nlt", "love is patient"],
    ["James 1", null, "James 1"], ["king", null, "king"], ["new", null, "new"], ["The Bereans", null, "The Bereans"], ["lamp", null, "lamp"], ["", null, ""],
  ] as const)("%s", (typed, id, rest) => expect(versionNamedIn(typed)).toEqual({ id, rest }))
})

describe("borrowing from a publisher", () => {
  const asked: [url: string, headers: Record<string, string>][] = []
  let answer: (url: string) => Response
  beforeEach(() => {
    asked.length = 0
    answer = (url) =>
      Response.json(url.includes("/passages/") ? { id: "JHN.3", content: whole(36), reference: "John 3" } : { title: "New International Version", copyright: "Holy Bible, NIV® Copyright © 2011 by Biblica, Inc.®" }, {
        headers: { "Cache-Control": "public, max-age=86400" },
      })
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
    expect(await lentHere()).toEqual([])
    expect(await borrow("niv", john, 3)).toBeNull()
    expect(asked).toEqual([])
    vi.stubEnv("ESV_API_KEY", "ours")
    expect(await lentHere()).toEqual(["esv"])
  })

  it("only counts the ones whose license was accepted, and doesn't ask that again for every page", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2030-01-01T10:00:00Z") })
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    vi.stubEnv("ESV_API_KEY", "church-key")
    answer = (url) => Response.json({}, { status: /\/bibles\/(2692|1588)\//.test(url) ? 403 : 200 })
    expect(await lentHere()).toEqual(["niv", "esv"])
    expect(asked).toHaveLength(4)
    // A verse isn't needed for that, and theirs come with rules.
    expect(asked.map(([url]) => url).filter((url) => url.includes("youversion"))).toEqual(expect.arrayContaining(["https://api.youversion.com/v1/bibles/111/books/JHN"]))
    expect(asked.map(([url]) => url).join()).not.toContain("/passages/")
    expect(await lentHere()).toEqual(["niv", "esv"])
    expect(asked).toHaveLength(4)
    // They've accepted the next one. And while nobody answers, it's as it was.
    vi.setSystemTime(new Date("2030-01-01T11:01:00Z"))
    answer = (url) => {
      if (url.includes("/1588/")) throw new TypeError("fetch failed")
      return Response.json({})
    }
    expect(await lentHere()).toEqual(["niv", "esv", "nasb"])
  })

  it("asks without a word about keeping the answer. Next broke off every chapter of our own when it was told not to", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    vi.stubEnv("ESV_API_KEY", "church-key")
    // Whether they open is known for an hour, and it was asked just now.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2031-01-01T10:00:00Z") })
    await lentHere()
    await borrow("esv", bookBySlug("ruth")!, 3)
    const told = vi.mocked(fetch).mock.calls.map(([, how]) => Object.keys(how!))
    expect(told).toHaveLength(5)
    for (const how of told) expect(how).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(cache|next)$/)]))
  })

  it("never writes the key to the log, whatever goes wrong, and forgives how it was pasted", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", ' "church-\nkey"\n')
    await borrow("amp", bookBySlug("ruth")!, 1)
    expect(asked[0][1]).toMatchObject({ "X-YVP-App-Key": "church-key" })
    answer = () => {
      throw new TypeError('Headers.append: "church-key" is an invalid header value.')
    }
    await borrow("amp", bookBySlug("ruth")!, 2)
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).toMatch(/invalid header value/)
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain("church-key")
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

  it("uses an answer again only for as long as YouVersion says, and never for longer than ten minutes", async () => {
    const says = (headers: Record<string, string>) => mayUseAgainFor(new Response(null, { headers }))
    expect(says({ "Cache-Control": "public, max-age=86400" })).toBe(600_000)
    expect(says({ "Cache-Control": "max-age=120", Age: "30" })).toBe(90_000)
    for (const headers of [{}, { "Cache-Control": "public" }, { "Cache-Control": "no-store" }, { "Cache-Control": "private, max-age=600" }, { "Cache-Control": "no-cache, max-age=600" }, { "Cache-Control": "max-age=60", Age: "60" }, { "Cache-Control": "s-max-age=60" }]) {
      expect(says(headers as Record<string, string>), JSON.stringify(headers)).toBe(0)
    }
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    answer = (url) => Response.json(url.includes("/passages/") ? { content: whole(47) } : { copyright: "© Biblica" })
    await borrow("niv", john, 5)
    await borrow("niv", john, 5)
    expect(asked).toHaveLength(4)
  })

  it("leaves a publisher alone for as long as it asks when we've asked too much", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2020-01-01T10:00:00Z") })
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    const well = answer
    answer = () => new Response("Rate limit exceeded.", { status: 429, headers: { "Retry-After": "90" } })
    expect(await borrow("niv", john, 6)).toBeNull()
    const before = asked.length
    answer = well
    vi.setSystemTime(new Date("2020-01-01T10:01:00Z"))
    expect(await borrow("niv", john, 3)).toBeNull()
    expect(asked).toHaveLength(before)
    vi.setSystemTime(new Date("2020-01-01T10:02:00Z"))
    expect(await borrow("niv", john, 3)).not.toBeNull()
  })

  it("asks Crossway for the ESV", async () => {
    vi.stubEnv("ESV_API_KEY", "church-key")
    answer = () => Response.json({ passages: [Array.from({ length: 51 }, (_, i) => `[${i + 1}] Verse ${i + 1}.`).join(" ")] })
    const lent = await borrow("esv", john, 1)
    expect(asked[0][0]).toMatch(/^https:\/\/api\.esv\.org\/v3\/passage\/text\/\?q=John\+1&/)
    expect(asked[0][1]).toMatchObject({ Authorization: "Token church-key" })
    expect(lent!.rights).toMatch(/^Scripture quotations are from the ESV® Bible .* Crossway, .* one half of any book of the ESV Bible\.$/)
    expect(lent!.text.verses).toHaveLength(51)
  })

  it("has nothing when the licence isn't accepted, the words came without their owner's name, or there's no answer", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    answer = () => Response.json({ message: "Access denied for 1588" }, { status: 403 })
    expect(await borrow("amp", john, 4)).toBeNull()
    answer = (url) => Response.json(url.includes("/passages/") ? { content: whole(54) } : { title: "AMP", copyright: "" })
    expect(await borrow("amp", john, 4)).toBeNull()
    // Only the beginning of it: half a chapter is worse than a link.
    answer = (url) => Response.json(url.includes("/passages/") ? { content: whole(20) } : { title: "AMP", copyright: "© Lockman" })
    expect(await borrow("amp", john, 4)).toBeNull()
    answer = () => {
      throw new TypeError("fetch failed")
    }
    expect(await borrow("amp", john, 4)).toBeNull()
    answer = (url) => Response.json(url.includes("/passages/") ? { content: whole(54) } : { title: "AMP", copyright: "© Lockman" })
    expect(await borrow("amp", john, 4)).toMatchObject({ rights: "© Lockman" })
  })
})
