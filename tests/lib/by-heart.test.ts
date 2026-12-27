import { describe, expect, it } from "vitest"
import { BY_HEART, byHeart } from "@/lib/bible/by-heart"
import { formatRef } from "@/lib/bible/refs"
import { searchBible } from "@/lib/bible/search"

const first = (typed: string, n = 1) => byHeart(typed).refs.slice(0, n).map(formatRef)
const found = async (typed: string) => {
  const { byHeart, verses, close } = await searchBible(typed)
  return [...byHeart, ...verses.slice(0, 6), ...close].map(({ ref }) => formatRef(ref))
}

describe("each one on the list", () => {
  it("is found by its own words, all of them or only the first few", () => {
    for (const [ref, ...known] of BY_HEART) {
      for (const typed of known) {
        expect(first(typed), typed).toEqual([ref])
        const few = typed.split(" ").slice(0, 6).join(" ")
        expect(first(few, 9), few).toContain(ref)
      }
    }
  })
})

describe("a verse somebody knows in Tagalog", () => {
  it("is found by a part of it, the way people type", async () => {
    for (const [typed, ref] of [
      ["Ang Panginoon ang aking pastol", "Psalm 23:1"],
      ["ako ang daan ang katotohanan at ang buhay", "John 14:6"],
      ["ako ang daan", "John 14:6"],
      ["Sapagkat gayon na lamang ang pag-ibig ng Diyos sa sanlibutan", "John 3:16"],
      ["gayon na lamang ang pagibig ng Dios", "John 3:16"],
      ["magtiwala sa Panginoon nang buong puso", "Proverbs 3:5"],
      ["Lumapit kayo sa akin kayong lahat na napapagod", "Matthew 11:28"],
      ["lahat ng bagay ay magagawa ko dahil kay Cristo", "Philippians 4:13"],
      ["walang imposible sa Diyos", "Luke 1:37"],
      ["ibigin mo ang iyong kapwa", "Matthew 22:39"],
      ["ang salita mo ay ilawan sa aking paa", "Psalm 119:105"],
      ["huwag kang matakot sapagkat ako'y sumasaiyo", "Isaiah 41:10"],
      ["hindi kita iiwan ni pababayaan", "Hebrews 13:5"],
      ["ang Diyos ay pag-ibig", "1 John 4:8"],
      ["kabayaran ng kasalanan ay kamatayan", "Romans 6:23"],
      ["ako ang ilaw ng sanlibutan", "John 8:12"],
      ["kayo ang ilaw ng sanlibutan", "Matthew 5:14"],
      ["walang makapaghihiwalay sa atin sa pag-ibig ng Diyos", "Romans 8:39"],
      ["ako ang tinapay ng buhay", "John 6:35"],
      ["wag kang matakot kasama mo ako", "Isaiah 41:10"],
      ["Diyos ko, Diyos ko, bakit mo ako pinabayaan", "Matthew 27:46"],
    ] as const) {
      expect(first(typed), typed).toEqual([ref])
      expect((await found(typed))[0], typed).toBe(ref)
    }
    // Said just like that, it's this one and no other.
    expect(first("ako ang daan", 5)).toEqual(["John 14:6"])
    for (const [typed, ref] of [["ang aking pastol", "Psalm 23:1"]] as const) {
      expect(first(typed, 5), typed).toEqual([ref])
    }
  })

  it("isn't found by two words that are in a dozen of them, unless they stand side by side", () => {
    for (const typed of ["mahal ka ng Diyos", "mahal ba ako ng Diyos", "may plano ang Diyos sa buhay ko", "ang puso ng Panginoon"]) expect(first(typed, 9), typed).toEqual([])
    expect(first("ang Diyos ay pag-ibig")).toEqual(["1 John 4:8"])
    expect(first("walang imposible sa Diyos")).toEqual(["Luke 1:37"])
  })

  it("can be one word, and then it's all that have it", async () => {
    expect(first("pastol", 5).sort()).toEqual(["John 10:11", "Psalm 23:1"])
    expect(await found("kamatayan")).toEqual(expect.arrayContaining(["Romans 6:23", "Psalm 23:4"]))
    expect((await found("pag-ibig")).length).toBeGreaterThan(2)
  })
})

describe("a verse somebody knows from another English Bible", () => {
  it("is found though hardly a word is the same here", async () => {
    for (const [typed, ref] of [
      ["Don't let anyone look down on you because you are young", "1 Timothy 4:12"],
      ["you reap what you sow", "Galatians 6:7"],
      ["dont worry about anything instead pray about everything", "Philippians 4:6"],
      ["nothing is impossible with God", "Luke 1:37"],
      ["take up your cross", "Matthew 16:24"],
      ["do not merely listen to the word", "James 1:22"],
      ["commit to the Lord whatever you do", "Proverbs 16:3"],
    ] as const) {
      expect((await found(typed))[0], typed).toBe(ref)
    }
  })

  it("doesn't push in where the words themselves are found, or where nothing is meant", async () => {
    for (const typed of ["bread", "light of the world", "jesus wept", "the beginning of wisdom"]) expect(await searchBible(typed), typed).toMatchObject({ byHeart: [], close: [] })
    for (const typed of ["wifi", "asdf qwer", "kumusta ka na", "ang mga nasa"]) expect(byHeart(typed).refs, typed).toEqual([])
    expect((await searchBible("the lord is my shepherd")).verses[0].ref).toMatchObject({ book: "PSA", chapter: 23, verse: 1 })
  })
})
