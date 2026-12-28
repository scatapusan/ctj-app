import { beforeAll, describe, expect, it } from "vitest"
import { findWords } from "@/lib/bible/find-words"
import { formatRef } from "@/lib/bible/refs"
import { searchBible, type Found } from "@/lib/bible/search"

/*
 * Searching the Tagalog Bible, the way people here type: with no strokes, no
 * apostrophes, a chat's spelling, or another Bible's words.
 */
const names = (found: Found[]) => found.map(({ ref }) => formatRef(ref))
const marked = ({ pieces }: Found) => pieces.filter((piece) => piece.marked).map((piece) => piece.text)
const whole = ({ pieces }: Found) => pieces.map((piece) => piece.text).join("")
const find = async (typed: string, asked?: Parameters<typeof findWords>[1]) => (await findWords(typed, asked)).results
const first = async (typed: string) => names([...(await find(typed)).byHeart, ...(await find(typed)).verses, ...(await find(typed)).close])[0]
const lines = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => line.trim())

beforeAll(async () => {
  await findWords("babasahin muna lahat")
}, 60_000)

describe("searching in Tagalog", () => {
  it.each([
    ["ang Panginoon ang aking pastol", "Psalm 23:1"],
    ["ganito kamahal ng Diyos ang sanlibutan", "John 3:16"],
    ["ako ang daan ang katotohanan at ang buhay", "John 14:6"],
    ["humingi kayo at bibigyan kayo", "Matthew 7:7"],
    ["kayo ang asin ng mundo", "Matthew 5:13"],
    ["igalang mo ang iyong ama at ina", "Exodus 20:12"],
    ["huwag kang papatay", "Exodus 20:13"],
    ["walang tigil kayong manalangin", "1 Thessalonians 5:17"],
    // In a chat.
    ["wag kang matakot", "Joshua 1:9"],
    ["umiyak si jesus", "John 11:35"],
    ["wag kang magnakaw", "Exodus 20:15"],
    ["unahin nyo ang kaharian ng diyos", "Matthew 6:33"],
    // As another Bible has it.
    ["si Yahweh ang aking pastol", "Psalm 23:1"],
    ["gayon na lamang ang pag-ibig ng Diyos sa sangkatauhan", "John 3:16"],
    ["mapalad ang mga nagdadalamhati", "Matthew 5:4"],
    ["ang salita mo ay tanglaw sa aking landas", "Psalm 119:105"],
    ["huwag ninyong ikabahala ang araw ng bukas", "Matthew 6:34"],
  ])("'%s' is %s", async (typed, ref) => {
    expect(await first(typed)).toBe(ref)
  })

  it("shows it in the Tagalog Bible's own words, and it opens there", async () => {
    const [verse] = (await find("kayo ang ilaw ng mundo")).verses
    expect(verse).toMatchObject({ version: "asnd", ref: { book: "MAT", chapter: 5, verse: 14 } })
    expect(marked(verse)).toEqual(["Kayo ang ilaw ng mundo"])
    expect(whole(verse)).toMatch(/^“Kayo ang ilaw ng mundo na hindi maikukubli/)
  })

  it("doesn't mind how it's written", async () => {
    const same = async (...typed: string[]) => {
      const [one, ...others] = await Promise.all(typed.map(async (words) => ({ total: (await find(words)).total, verses: names((await find(words)).verses) })))
      expect(one.verses.length, typed[0]).toBeGreaterThan(0)
      for (const [i, other] of others.entries()) expect(other, typed[i + 1]).toEqual(one)
    }
    await same("pag-ibig", "pagibig", "pag ibig", "PAG-IBIG")
    await same("pag-asa", "pag asa")
    await same("huwag kang matakot", "wag kang matakot")
    await same("sa'yo", "sayo", "sa iyo", "sa’yo")
    await same("ako'y", "akoy", "ako ay")
    await same("ninyo", "n'yo", "nyo", "niyo")
    await same("sa kanya", "sakanya", "sa kaniya")
    await same("ngayon ay", "ngayo'y")
    await same("Hesu-Kristo", "jesu cristo", "hesukristo", "Hesus Kristo")
    await same("iba't ibang", "ibat ibang")
    await same("araw-araw", "araw araw")
    await same("Banal na Espiritu", "espiritu santo")
  })

  it("marks the words, wherever they are in it", async () => {
    // 'Patawad' is no word by itself in this Bible.
    const { verses } = await find("patawad")
    expect(verses.length).toBeGreaterThan(20)
    for (const verse of verses) for (const word of marked(verse)) expect(word.toLowerCase()).toMatch(/patawad/)
    // It's an apostrophe there, and two words here.
    expect(marked((await find("igalang mo ang iyong ama at ina")).byHeart[0])).toEqual(["Igalang mo ang iyong ama’t ina"])
    expect(marked((await find("matakot")).verses[0]).every((word) => /matakot/i.test(word))).toBe(true)
  })

  it("finds a word with something in front of it or behind, and not another word that begins like it", async () => {
    const all = async (typed: string) => (await find(typed)).verses.flatMap(marked).map((word) => word.toLowerCase())
    expect(await all("kasal")).not.toContain("kasalanan")
    expect((await all("manahimik ka")).length).toBeGreaterThan(0)
    expect(await all("naghihintay")).toContain("naghihintay")
    expect(await all("mahal")).not.toContain("mahalaga")
    for (const word of await all("Diyos")) expect(word).not.toMatch(/diyos-diyos/)
    expect((await all("puso")).every((word) => /^puso(ng)?$|^puso’[ty]$/.test(word))).toBe(true)
  })

  it("puts a slip right and says so, but doesn't turn one word into another", async () => {
    for (const [typed, right] of [["kapayapan", "kapayapaan"], ["pananamplataya", "pananampalataya"], ["matapng", "matapang"]]) expect((await find(typed)).instead, typed).toBe(right)
    expect((await find("grasya")).instead).toBeUndefined()
    expect(names((await find("grasya")).byHeart)).toContain("Ephesians 2:8")
  })

  it("has a few verses about what many look for, in Tagalog when that's how they typed it", async () => {
    for (const typed of ["pag-ibig", "takot", "pamilya", "anong sabi ng Bible tungkol sa pera", "jowa", "pasko"]) {
      const { topic, byHeart } = await find(typed)
      expect(topic, typed).toBe(true)
      expect(byHeart.length, typed).toBeGreaterThan(1)
      for (const { version } of byHeart) expect(version, typed).toBe("asnd")
    }
  })

  it("shows what comes closest when nothing has all of it", async () => {
    const { verses, close } = await find("pag-ibig ng ina sa anak")
    expect(verses).toEqual([])
    expect(close.length).toBeGreaterThan(2)
    for (const verse of close) expect(marked(verse).length).toBeGreaterThan(0)
  })

  it("looks in one half of the Bible, and counts both", async () => {
    const [all, old, later] = [await find("kapayapaan"), await find("kapayapaan", { part: "old" }), await find("kapayapaan", { part: "new" })]
    for (const half of [old, later]) expect(half.total).toEqual(all.total)
    expect(names(old.verses)[0]).toMatch(/^Genesis/)
    expect(names(later.verses)[0]).toMatch(/^Matthew/)
  })

  it("keeps verses that are told together as they are", async () => {
    const { verses } = await find("anak ni Joctan")
    for (const { ref } of verses) expect(ref.toVerse).toBeGreaterThanOrEqual(ref.verse!)
  })
})

describe("telling Tagalog from English", () => {
  it("leaves English in English", async () => {
    const english = `
      love
      the lord is my shepherd
      jesus wept
      be still and know
      David
      amen
      5000 men
      beleive
      fear not for i am with you
      no one
      to be
      at the end
      may the lord bless you
      Israel
      exam
      crush
      Goliath
      in him we live and move
      i can do all things
      charity suffereth long
      ate
      so loved`
    for (const typed of lines(english)) {
      const { results } = await findWords(typed)
      for (const { version } of [...results.verses, ...results.byHeart, ...results.close]) expect(version, typed).toBeUndefined()
    }
  })

  it("knows a word that both have by which one has it far more", async () => {
    // Anak is a giant in the English one.
    expect((await find("anak")).verses[0].version).toBe("asnd")
    expect((await find("ama")).verses[0].version).toBe("asnd")
  })

  it("takes the words that both have from the one they read in", async () => {
    const { results, inOthers, othersFirst } = await findWords("Abraham", { readsIn: "asnd" })
    expect(results.verses[0].version).toBeUndefined()
    expect(inOthers.map(({ version }) => version)).toContain("asnd")
    expect(othersFirst).toBe(true)
    expect((await findWords("Abraham")).inOthers.map(({ version }) => version)).not.toContain("asnd")
  })

  it("shows what many look for in the Bible they read in", async () => {
    const [verse] = (await find("love", { readsIn: "asnd" })).byHeart
    expect(whole(verse)).toBe("Ang taong may pag-ibig ay matiisin, mabait, hindi marunong mainggit, hindi hambog o mapagmataas,")
    expect((await find("love", { readsIn: "kjv" })).byHeart[0]).toMatchObject({ version: "kjv", pieces: [{ text: expect.stringMatching(/^Charity suffereth long/) }] })
    expect((await find("love", { readsIn: "niv" })).byHeart[0].version).toBeUndefined()
    // Tagalog words are looked for in Tagalog, whatever they read in.
    for (const readsIn of ["bsb", "kjv", "niv", "asnd"] as const) expect((await find("ako ang daan", { readsIn })).byHeart[0], readsIn).toMatchObject({ version: "asnd", ref: { book: "JHN", chapter: 14, verse: 6 } })
  })
})

describe("what hurts, in Tagalog", () => {
  const help = async (typed: string) => (await findWords(typed)).help

  it("gets the same help as before there was a Tagalog Bible, also when the words are in it", async () => {
    const first = `
      gusto ko nang mamatay
      gusto ko na mamatay
      patayin nyo na lang ako
      patayin n'yo na lang ako
      gusto nila akong patayin
      ginahasa ako
      sinasaktan niya ako
      magpapakamatay na ako
      buntis ako
      wala na akong silbi
      ayoko nang mabuhay`
    for (const typed of lines(first)) expect(await help(typed), typed).toBe("first")
    const beside = `
      wala akong kaibigan
      natatakot ako
      tulungan mo ako
      iniwan ako
      hindi ko na kaya`
    for (const typed of lines(beside)) expect(await help(typed), typed).not.toBeNull()
    // They're word for word in it, and that changes nothing.
    expect((await find("patayin n'yo na lang ako")).asTyped).toBe(true)
  })

  it("never has less than the first search says, for less than half a verse", async () => {
    const { helpFor } = await import("@/lib/bible/hurts")
    for (const typed of ["pagod na ako", "gusto ko nang mamatay", "wala akong kaibigan", "bakit pa ako isinilang", "ako'y nag-iisa", "takot na takot ako"]) {
      expect(await help(typed), typed).toBe(helpFor(typed, await searchBible(typed)))
    }
  })

  it("stands beside a verse that somebody typed nearly whole, or isn't there", async () => {
    expect(await help("Ang Panginoon ang aking pastol, hindi ako magkukulang ng anuman")).toBeNull()
    expect(await help("Dumaan man ako sa madilim na libis ng kamatayan, hindi ako matatakot dahil kayo’y aking kasama")).toBeNull()
    expect(await help("huwag kang matakot")).toBeNull()
  })
})
