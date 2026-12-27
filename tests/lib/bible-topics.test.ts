import { describe, expect, it } from "vitest"
import { formatRef } from "@/lib/bible/refs"
import { searchBible } from "@/lib/bible/search"
import { aboutTopic, TOPICS } from "@/lib/bible/topics"

const about = async (typed: string) => {
  const { byHeart, topic } = await searchBible(typed)
  return topic ? byHeart.map(({ ref }) => formatRef(ref)) : null
}

describe("what many look for", () => {
  it("has the best known verses first, and then all that have the word", async () => {
    const { byHeart, verses, total } = await searchBible("love")
    expect(byHeart.map(({ ref }) => formatRef(ref))).toEqual(["1 Corinthians 13:4", "John 3:16", "1 John 4:19", "John 13:34"])
    expect(total.old + total.new).toBeGreaterThan(400)
    expect(verses).toHaveLength(50)
    // Not twice on one page.
    const forgive = await searchBible("forgiveness")
    const top = forgive.byHeart.map(({ ref }) => formatRef(ref))
    expect(forgive.verses.map(({ ref }) => formatRef(ref)).filter((ref) => top.includes(ref))).toEqual([])
    // In Tagalog there is only that.
    expect(await about("pag-ibig")).toEqual(await about("love"))
    expect((await searchBible("love", "old")).topic).toBeUndefined()
  })

  it("is heard in how somebody says they are", async () => {
    for (const [typed, topic] of [["i feel so alone", "lonely"], ["im tired", "tired"], ["sobrang pagod na ako", "tired"], ["natatakot ako", "fear"], ["ang lungkot ko", "sad"], ["I'm worried", "worry"], ["please heal me lord", "healing"]]) {
      expect(await about(typed), typed).toEqual(await about(topic))
    }
    // That one is a verse, and it comes first.
    expect((await searchBible("when i am afraid")).topic).toBeUndefined()
    for (const typed of ["help me lord", "my god", "i am", "lord"]) expect(await about(typed), typed).toBeNull()
  })

  it("has verses that are really there, each word in one place only", async () => {
    const words = TOPICS.flatMap(([asked]) => asked.split(", "))
    expect(words.filter((word, i) => words.indexOf(word) !== i)).toEqual([])
    for (const word of words) expect(aboutTopic(word).length, word).toBeGreaterThan(1)
    for (const [asked, ...refs] of TOPICS) {
      const { byHeart } = await searchBible(asked.split(", ")[0])
      expect(byHeart.map(({ ref }) => formatRef(ref)).sort(), asked).toEqual([...refs].sort())
    }
  })
})

describe("something this Bible has no word for", () => {
  it("has a few verses that are about it", async () => {
    expect(await about("Christmas")).toEqual(["Luke 2:11", "Isaiah 9:6", "Matthew 1:23", "John 1:14"])
    expect(await about("pasko")).toEqual(await about("christmas"))
    expect((await about("communion"))![0]).toBe("1 Corinthians 11:24")
    for (const typed of ["exam", "birthday", "self-esteem", "dating", "barkada", "easter", "trinity", "graduation", "bible verses for birthday"]) expect((await about(typed))?.length, typed).toBeGreaterThan(1)
    // Not 'examine' and 'example'.
    expect((await searchBible("exam")).total).toEqual({ old: 0, new: 0 })
    // The word itself is there too. It comes after them.
    expect((await searchBible("birthday")).verses.length).toBeGreaterThan(0)
  })

  it("isn't taken for a slip in another word", async () => {
    for (const typed of ["communion", "christmas", "heresy", "providence", "transformation", "addiction", "dating", "gender", "adonai", "revilers", "discipling"]) {
      expect((await searchBible(typed)).instead, typed).toBeUndefined()
    }
    for (const [typed, right] of [["forgivness", "forgiveness"], ["beleive", "believe"], ["strenght", "strength"]]) expect((await searchBible(typed)).instead).toBe(right)
  })
})

it("knows a question about something from the thing itself", async () => {
  const love = (await searchBible("love")).total
  for (const typed of ["verses about love", "Bible verse about love", "what does the bible say about love?", "talata tungkol sa love", "ano ang sabi ng Bible tungkol sa love"]) {
    expect(await searchBible(typed), typed).toMatchObject({ total: love, about: "love" })
  }
  expect((await searchBible("love")).about).toBeUndefined()
})
