import { beforeAll, describe, expect, it } from "vitest"
import { formatRef } from "@/lib/bible/refs"
import { searchBible, type Found } from "@/lib/bible/search"

const names = (found: Found[]) => found.map(({ ref }) => formatRef(ref))
const marked = ({ pieces }: Found) => pieces.filter((piece) => piece.marked).map((piece) => piece.text)
const whole = ({ pieces }: Found) => pieces.map((piece) => piece.text).join("")

beforeAll(async () => {
  await searchBible("reading all of it once")
})

describe("searching the Bible", () => {
  it("finds the verses with all of the words, however they're typed", async () => {
    const { verses, total } = await searchBible("  jesus WEPT ")
    expect(names(verses)).toEqual(["John 11:35", "Matthew 26:75", "Mark 14:72", "Luke 19:41"])
    expect(total).toEqual({ old: 0, new: 4 })
    expect(marked(verses[0])).toEqual(["Jesus wept"])
    // Quote marks, apostrophes and the comma in a number don't matter.
    for (const typed of ["God's will", "“God’s will”", "gods will"]) {
      expect(names((await searchBible(typed)).verses), typed).toContain("1 Thessalonians 5:18")
    }
    expect(names((await searchBible("5000 men")).verses)).toContain("Judges 20:45")
  })

  it("puts a whole phrase first, and everything else in the Bible's order", async () => {
    const { verses, total } = await searchBible("living water")
    const phrase = verses.filter((one) => /living water/i.test(whole(one)))
    expect(verses.slice(0, phrase.length)).toEqual(phrase)
    expect(phrase.length).toBeGreaterThan(3)
    expect(total.old + total.new).toBeGreaterThan(phrase.length)
    expect(names(phrase)).toContain("John 4:10")
    expect(names(phrase).indexOf("John 7:38")).toBeGreaterThan(names(phrase).indexOf("Jeremiah 2:13"))
  })

  it("finds loved and loves for 'love', but not since and sing for 'sin'", async () => {
    const love = (await searchBible("love world", "new")).verses
    expect(marked(love.find((one) => formatRef(one.ref) === "John 3:16")!)).toEqual(["loved", "world"])
    for (const verse of (await searchBible("sin")).verses) for (const word of marked(verse)) expect(word.toLowerCase()).toBe("sin")
  })

  it("says how many there are, and sends the first fifty", async () => {
    const [both, old, later] = await Promise.all([searchBible("love"), searchBible("love", "old"), searchBible("love", "new")])
    expect(both.verses).toHaveLength(50)
    expect(both.total.old).toBeGreaterThan(200)
    expect(both.total.new).toBeGreaterThan(150)
    // Both halves are counted either way, for whoever wants to see the other one.
    for (const half of [old, later]) expect(half.total).toEqual(both.total)
    expect(names(old.verses)[0]).toMatch(/^Genesis/)
    expect(names(later.verses)[0]).toMatch(/^Matthew/)
    expect(both.close).toEqual([])
  })

  it("keeps a verse's own words whole, whatever is marked in it", async () => {
    for (const verse of (await searchBible("the word was god")).verses) expect(whole(verse)).toMatch(/word/i)
    const [first] = (await searchBible("in the beginning was the word")).verses
    expect(whole(first)).toBe("In the beginning was the Word, and the Word was with God, and the Word was God.")
  })

  it("knows what they meant when a word has a slip in it, and says so", async () => {
    for (const [typed, right] of [
      ["forgivness", "forgiveness"],
      ["beleive", "believe"],
      ["strenght", "strength"],
      ["rejoyce always", "rejoice always"],
      ["love your nieghbor", "love your neighbor"],
      ["rightousness", "righteousness"],
      ["sheperd", "shepherd"],
      ["resurection", "resurrection"],
      ["annointed", "anointed"],
      ["hapiness", "happiness"],
      ["happyness", "happiness"],
      ["obediance", "obedience"],
      ["patiance", "patience"],
      ["salvasion", "salvation"],
      ["wisdon", "wisdom"],
      ["jeruselem", "jerusalem"],
      ["encouragment", "encouragement"],
    ]) {
      const { instead, verses } = await searchBible(typed)
      expect([typed, instead]).toEqual([typed, right])
      expect(verses.length).toBeGreaterThan(0)
    }
    expect(names((await searchBible("the lord is my sheperd")).verses)[0]).toBe("Psalm 23:1")
    // Without one, there's nothing to say. Nor when they've only begun a word.
    for (const typed of ["forgiveness", "forgiv", "neighbour"]) expect((await searchBible(typed)).instead, typed).toBeUndefined()
  })

  it("doesn't make another word of one that just isn't in the Bible", async () => {
    for (const typed of ["wifi", "depression", "facebook", "suicide", "boyfriend", "stress", "bullying"]) expect((await searchBible(typed)).instead, typed).toBeUndefined()
  })

  it("only offers another word when it isn't clear that it was a slip", async () => {
    for (const [typed, offer] of [["sleepover", "sleeper"], ["the lord is my shepard", "the lord is my shepherd"], ["the prodical son", "the prodigal son"]]) {
      const found = await searchBible(typed)
      expect([typed, found.instead, found.offer]).toEqual([typed, undefined, offer])
      expect(found.verses).toEqual([])
    }
    for (const typed of ["hurting", "incest", "mental health", "cremation", "sports", "losing", "winning", "halloween"]) expect((await searchBible(typed)).instead, typed).toBeUndefined()
    for (const typed of ["texts", "love", "forgivness", "wifi", "texting", "stepdad", "lottery", "reunion", "bullies", "scammer"]) {
      const { offer, instead } = await searchBible(typed)
      expect([typed, offer, typed === "forgivness" ? undefined : instead]).toEqual([typed, undefined, undefined])
    }
    // What nobody hears isn't another word.
    for (const [typed, right] of [["ressurection", "resurrection"], ["babtism", "baptism"], ["babtized", "baptized"]]) expect((await searchBible(typed)).instead).toBe(right)
  })

  it("knows the people in it by their Tagalog names, and what people type in a chat", async () => {
    for (const [typed, right] of [["maria", "mary"], ["moises", "moses"]]) expect((await searchBible(typed)).instead).toBe(right)
    expect(names((await searchBible("luv ur neighbor")).verses)).toContain("Matthew 22:39")
    // That one is a city.
    expect(names((await searchBible("ur of the chaldeans")).verses)).toContain("Genesis 11:31")
    expect(names((await searchBible("your", "old")).verses)).not.toContain("Genesis 11:28")
  })

  it("puts a story of violence or rape behind the others, and counts it", async () => {
    const hard = /^(Genesis (19|34|38)|Judges (19|20|21)|2 Samuel (11|13)|Ezekiel (16|23)|Hosea 9):/
    // With fifty or fewer, it's there.
    for (const [typed, last] of [["concubine", "Judges 19:25"], ["pregnant", "2 Samuel 11:5"]]) {
      const { verses, total } = await searchBible(typed, "old")
      expect([typed, names(verses).length]).toEqual([typed, total.old])
      expect(names(verses)[0], typed).not.toMatch(hard)
      expect(names(verses), typed).toContain(last)
    }
    // With more, the fifty that show are others, as long as there are that many.
    for (const typed of ["my father", "sister"]) {
      const { verses, total } = await searchBible(typed, "old")
      expect(total.old, typed).toBeGreaterThan(50)
      expect(names(verses).filter((name) => hard.test(name)), typed).toEqual([])
    }
    // And only what's hard in a chapter: the rest of it is some of the best there is.
    expect(names((await searchBible("chariots of fire")).verses)[0]).toBe("2 Kings 6:17")
    expect(names((await searchBible("be holy")).verses)).toContain("Leviticus 20:7")
    // Whoever looks for it finds it.
    expect(names((await searchBible("amnon and tamar")).verses)[0]).toBe("2 Samuel 13:2")
  })

  it("doesn't take 'I feel' for what somebody feels", async () => {
    for (const typed of ["i feel weird", "i feel sad", "i feel so numb inside", "i am feeling weird"]) {
      const { verses, close } = await searchBible(typed)
      expect(names([...verses, ...close]), typed).not.toContain("Proverbs 23:35")
    }
  })

  it("finds nothing when there is nothing", async () => {
    for (const typed of ["", " ,. ", "wifi", "the wifi", "asdf qwer"]) {
      expect(await searchBible(typed), typed).toEqual({ verses: [], total: { old: 0, new: 0 }, byHeart: [], close: [], asTyped: false })
    }
  })
})

describe("a verse remembered from another Bible", () => {
  it("is among the closest", async () => {
    for (const [typed, meant] of [
      ["god loves the world", "John 3:16"],
      ["do not be anxious about anything", "Philippians 4:6"],
      ["they will soar on wings like eagles", "Isaiah 40:31"],
      ["those who hope in the lord will renew their strength", "Isaiah 40:31"],
      ["greater is he that is in you", "1 John 4:4"],
      ["faith is the substance of things hoped for", "Hebrews 11:1"],
      ["do not conform to the pattern of this world", "Romans 12:2"],
      ["trust in the lord with all thine heart and lean not unto thine own understanding", "Proverbs 3:5"],
      ["a cheerful heart is good medicine", "Proverbs 17:22"],
      ["if anyone is in christ he is a new creature", "2 Corinthians 5:17"],
      ["come to me all who are weary and heavy laden", "Matthew 11:28"],
      ["cast all your cares upon him", "1 Peter 5:7"],
      ["above all else guard your heart", "Proverbs 4:23"],
    ]) {
      const { byHeart, verses, close } = await searchBible(typed)
      expect(names([...byHeart, ...verses, ...close]).slice(0, 3), typed).toContain(meant)
    }
  })

  it("is found word for word when only the English is older", async () => {
    expect(names((await searchBible("thy word is a lamp unto my feet")).verses)).toEqual(["Psalm 119:105"])
    expect(names((await searchBible("honour thy father and thy mother")).verses)).toContain("Exodus 20:12")
    expect(names((await searchBible("dont be afraid just believe")).verses)).toContain("Mark 5:36")
  })

  it("never shows the same verse twice", async () => {
    for (const typed of ["greater is he that is in you", "wings like eagles run weary", "weary burdened rest"]) {
      const { byHeart, verses, close } = await searchBible(typed)
      const all = names([...byHeart, ...verses, ...close])
      expect(new Set(all).size, typed).toBe(all.length)
    }
  })
})

it("answers in well under half a second", async () => {
  for (const typed of ["the", "trust in the lord with all thine heart and lean not unto thine own understanding in all thy ways"]) {
    // The best of three: the computer may be busy with something else.
    const took: number[] = []
    for (let i = 0; i < 3; i++) {
      const start = performance.now()
      await searchBible(typed)
      took.push(performance.now() - start)
    }
    expect(Math.min(...took), typed).toBeLessThan(400)
  }
})
