import { describe, expect, it } from "vitest"
import { findBook, nearestBook, sameNamed } from "@/lib/bible/books"
import { lookUp } from "@/lib/bible/look-up"
import { formatRef, formatRefs } from "@/lib/bible/refs"
import { understand } from "@/lib/bible/understand"

const read = (typed: string) => {
  const refs = understand(typed)
  return refs && formatRefs(refs)
}
const places = async (typed: string) => (await lookUp(typed))?.map(({ ref }) => formatRef(ref)) ?? null

describe("a book without its number", () => {
  it("is all of the books it could be, for somebody who doesn't know there are two", async () => {
    expect(await places("Corinthians 13")).toEqual(["1 Corinthians 13", "2 Corinthians 13"])
    expect(await places("corinthians 13:4")).toEqual(["1 Corinthians 13:4", "2 Corinthians 13:4"])
    expect(await places("Thessalonians 5:18")).toEqual(["1 Thessalonians 5:18"])
    expect(await places("Timothy 3:16")).toEqual(["1 Timothy 3:16", "2 Timothy 3:16"])
    expect(await places("Samuel 16:7")).toEqual(["1 Samuel 16:7", "2 Samuel 16:7"])
    expect(await places("Chronicles 7:14")).toEqual(["1 Chronicles 7:14", "2 Chronicles 7:14"])
    expect(await places("kings 19")).toEqual(["1 Kings 19", "2 Kings 19"])
  })

  it("is only the one that has the chapter, also with a slip or in short", async () => {
    expect(await places("peter 5:7")).toEqual(["1 Peter 5:7"])
    expect(await places("corintians 16")).toEqual(["1 Corinthians 16"])
    expect(await places("cor 13:4")).toEqual(["1 Corinthians 13:4", "2 Corinthians 13:4"])
  })

  it("doesn't get in the way of books that have a name of their own", async () => {
    expect(read("John 3:16")).toBe("John 3:16")
    expect(read("1 Corinthians 13:4")).toBe("1 Corinthians 13:4")
    expect(read("1 corintians 13")).toBe("1 Corinthians 13")
    expect(await places("love 13")).toBeNull()
    expect(await places("the 5 loaves")).toBeNull()
  })
})

describe("a book by itself", () => {
  it("can be called the gospel or the book of somebody", () => {
    for (const [typed, name] of [["the gospel of John", "John"], ["gospel according to st. luke", "Luke"], ["book of psalms", "Psalms"], ["letter to the romans", "Romans"], ["aklat ng Genesis", "Genesis"], ["sulat sa mga taga Roma", "Romans"]]) {
      expect(findBook(typed)?.name, typed).toBe(name)
    }
    expect(findBook("book of life")).toBeNull()
  })

  it("is all that have that name, and not a word that only looks like it", () => {
    const names = (typed: string) => sameNamed(typed).map(({ name }) => name)
    expect(names("Corinthians")).toEqual(["1 Corinthians", "2 Corinthians"])
    expect(names("peter")).toEqual(["1 Peter", "2 Peter"])
    expect(names("kings")).toEqual(["1 Kings", "2 Kings"])
    for (const typed of ["king", "love", "time", "faith"]) expect(names(typed), typed).toEqual([])
  })

  it("isn't an everyday word that looks like one: laughter, aunt, boss and prisoner", () => {
    for (const typed of ["tawa", "tita", "amo", "bilanggo", "romance"]) expect(nearestBook(typed)?.name, typed).toBeUndefined()
    for (const [typed, name] of [["gawa", "Acts"], ["mga gawa", "Acts"], ["tito", "Titus"], ["amos", "Amos"], ["romanz", "Romans"], ["malakias", "Malachi"]]) expect(nearestBook(typed)?.name, typed).toBe(name)
  })
})

describe("a place with words around it", () => {
  it("is still that place", () => {
    for (const typed of [
      "john 3:16 meaning",
      "what does john 3:16 mean",
      "What does John 3:16 say?",
      "read john 3:16",
      "explain John 3:16 please",
      "ano ibig sabihin ng john 3:16",
      "ano ang ibig sabihin ng Juan 3:16",
      "bible verse john 3:16",
      "Juan 3:16 sa Tagalog",
      "john 3:16 meaning tagalog",
    ]) {
      expect(read(typed), typed).toBe("John 3:16")
    }
    for (const typed of ["what does faith mean", "read the bible", "verse about love", "meaning of christmas"]) expect(understand(typed), typed).toBeNull()
  })

  it("can have the name that's printed in a Tagalog Bible", () => {
    for (const [typed, ref] of [
      ["unang corinto 13", "1 Corinthians 13"],
      ["ikalawang corinto 5:17", "2 Corinthians 5:17"],
      ["1 mga taga corinto 13", "1 Corinthians 13"],
      ["1 Mga Taga-Corinto 13:4", "1 Corinthians 13:4"],
      ["taga filipos 4:13", "Philippians 4:13"],
      ["mga taga-Efeso 2:8", "Ephesians 2:8"],
      ["mga taga-roma 8:28", "Romans 8:28"],
      ["first letter to the corinthians 13", "1 Corinthians 13"],
    ]) {
      expect(read(typed), typed).toBe(ref)
    }
  })

  it("isn't Psalm 15:1 when somebody counts to 151", async () => {
    expect(await places("psalm 151")).toBeNull()
    expect(await places("psalm 231")).toEqual(["Psalm 23:1"])
    expect(await places("john 316")).toEqual(["John 3:16"])
  })
})

describe("several at once, as in a chat", () => {
  it("can have and, &, +, a slash or only a space between them", () => {
    for (const typed of ["John 3:16 and Romans 8:28", "John 3:16 & Romans 8:28", "john 3:16, and rom 8:28", "John 3:16 / Rom 8:28", "John 3:16 + Rom 8:28", "John 3:16 Romans 8:28", "John 3:16 at Roma 8:28"]) {
      expect(read(typed), typed).toBe("John 3:16; Romans 8:28")
    }
    expect(read("Isaiah 41:10 Philippians 4:13")).toBe("Isaiah 41:10; Philippians 4:13")
    expect(read("1 John 4:8 1 Peter 5:7")).toBe("1 John 4:8; 1 Peter 5:7")
    expect(read("1 John 4:8 and 1 Peter 5:7")).toBe("1 John 4:8; 1 Peter 5:7")
    expect(understand("Proverbs 3:5 and 6")!.map(formatRef)).toEqual(["Proverbs 3:5", "Proverbs 3:6"])
  })

  it("reads what's beside the colon on the keyboard, and v without a space", () => {
    for (const typed of ["John 3;16", "john 3v16", "John ch3 v16", "John chapter 3, verse 16", "john 3 vs. 16"]) expect(read(typed), typed).toBe("John 3:16")
    expect(read("1 John 4;8")).toBe("1 John 4:8")
    // The way the missal has it, and one that was pasted with everything around it.
    for (const [typed, ref] of [["Juan 3,16", "John 3:16"], ["Mateo 5,3-12", "Matthew 5:3-12"], ["john 3:16!", "John 3:16"], ["“John 3:16”", "John 3:16"], ["Psalm 139:1-6,13-16", "Psalm 139:1-6; 139:13-16"]]) expect(read(typed), typed).toBe(ref)
    // With a space it's two chapters, as in our own lessons.
    expect(understand("John 3; 16")!.map(formatRef)).toEqual(["John 3", "John 16"])
  })

  it("knows half a verse, and what comes after one", () => {
    for (const [typed, ref] of [["john 3:16b", "John 3:16"], ["1 cor 13:4a", "1 Corinthians 13:4"], ["john 3:16ff", "John 3:16"], ["Rom 8:28f.", "Romans 8:28"]]) expect(read(typed), typed).toBe(ref)
  })

  it("reads a missal's comma with a space as a verse, and as chapters only where that could be", async () => {
    expect(await places("Jn 6, 35")).toEqual(["John 6:35"])
    expect(await places("Mt 5, 3-12")).toEqual(["Matthew 5:3-12"])
    expect(await places("Lk 1, 46-55")).toEqual(["Luke 1:46-55"])
    expect(await places("1 Jn 4, 8")).toEqual(["1 John 4:8"])
    expect(await places("John 3, 16")).toEqual(["John 3:16", "John 3", "John 16"])
    // John 3 has no verse 99, nor a chapter.
    expect(await places("Psalm 23, 91")).toEqual(["Psalm 23", "Psalm 91"])
  })

  it("leaves words alone", () => {
    for (const typed of ["faith and works", "love your enemies", "salt and light", "10 commandments", "2 fish and 5 loaves"]) expect(understand(typed), typed).toBeNull()
  })
})
