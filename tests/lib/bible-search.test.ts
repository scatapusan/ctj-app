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
    for (const [typed, right] of [["forgivness", "forgiveness"], ["beleive", "believe"], ["strenght", "strength"], ["rejoyce always", "rejoice always"], ["love your nieghbor", "love your neighbor"]]) {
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
