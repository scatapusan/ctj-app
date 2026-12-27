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
    // And only the word that says it is marked in them, if it's there.
    const marked = async (typed: string) => (await searchBible(typed)).byHeart.flatMap(({ pieces }) => pieces.filter((piece) => piece.marked).map(({ text }) => text.toLowerCase()))
    expect(await marked("i feel so alone")).toEqual([])
    expect(new Set(await marked("i am so weary"))).toEqual(new Set(["weary"]))
    // That one is a verse, and it comes first.
    expect((await searchBible("when i am afraid")).topic).toBeUndefined()
    for (const typed of ["my god", "i am", "lord", "help me love my wifi"]) expect(await about(typed), typed).toBeNull()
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

describe("what people here look for on a hard day, and on a good one", () => {
  /** The first verse says what kind of answer it is. */
  const first = async (typed: string) => (await about(typed))?.[0]

  it("has its own verses, the best known and gentlest ones", async () => {
    for (const [typed, ref] of [
      ["depression", "Psalm 34:18"],
      ["bible verse para sa depressed", "Psalm 34:18"],
      ["mental health", "Philippians 4:7"],
      ["grief", "Psalm 34:18"],
      ["condolence", "Psalm 34:18"],
      ["bible verse para sa lamay", "Psalm 34:18"],
      ["bible verse for father's day", "Psalm 103:13"],
      ["tatay", "Psalm 103:13"],
      ["Happy Mother’s Day", "Proverbs 31:28"],
      ["bible verse about pregnancy", "Psalm 139:13"],
      ["bible verse for pregnant woman", "Psalm 139:13"],
      ["bible verse for best friend", "Proverbs 17:17"],
      ["bagong taon", "Isaiah 43:19"],
      ["happy easter", "Luke 24:6"],
      ["mahal na araw", "Romans 5:8"],
      ["mahal ba ako ng Diyos", "John 3:16"],
      ["mahal ka ng Diyos", "John 3:16"],
      ["does God really love me", "John 3:16"],
      ["mahal", "1 Corinthians 13:4"],
      ["kasama ko ang Diyos", "Isaiah 41:10"],
      ["hindi ako nag-iisa", "Isaiah 41:10"],
      ["may plano ang Diyos sa buhay ko", "Jeremiah 29:11"],
      ["kalooban ng Diyos", "Romans 12:2"],
      ["i want to follow jesus", "Luke 9:23"],
      ["paano ako maliligtas", "Romans 10:9"],
      ["i feel rejected", "Psalm 27:10"],
      ["i feel guilty", "1 John 1:9"],
      ["will God forgive me", "1 John 1:9"],
      ["kinakabahan ako", "Philippians 4:6"],
      ["kahinaan", "2 Corinthians 12:9"],
      ["prodigal son", "Luke 15:11"],
      ["short bible verse", "John 3:16"],
    ]) {
      expect([typed, await first(typed)]).toEqual([typed, ref])
    }
  })

  it("hears it in a whole sentence", async () => {
    const [grief, rejection, breakUp] = await Promise.all([about("grief"), about("rejection"), about("break up")])
    for (const typed of ["my mom died", "my lola just passed away", "namatay si lola", "wala na si papa", "why did God let my mom die", "bible verse for someone who lost a loved one", "bible verse for my father who died", "patay na lola ko", "yumao na si lolo", "patay ang baby ko"]) {
      expect(await about(typed), typed).toEqual(grief)
    }
    for (const typed of ["my dad left us", "iniwan kami ni papa", "nobody loves me"]) expect(await about(typed), typed).toEqual(rejection)
    for (const typed of ["he broke up with me", "nag break kami", "niloko ako ng jowa ko"]) expect(await about(typed), typed).toEqual(breakUp)
    for (const typed of ["my husband has a girlfriend", "may jowa asawa ko", "nambababae asawa ko"]) expect(await about(typed), typed).toEqual(rejection)
    // These words stand in the Bible too, in some of its cruelest stories.
    for (const typed of ["son died", "father died", "my wife died", "my daughter is dead"]) expect(await about(typed), typed).toEqual(grief)
    // Neither is about somebody of theirs.
    for (const typed of ["lazarus died", "namatay siya para sa atin", "the lost coin"]) expect(await about(typed), typed).toBeNull()
  })
})

describe("a loss, and what only sounds like one", () => {
  const same = async (typed: string[], topic: string) => {
    for (const one of typed) expect(await about(one), one).toEqual(await about(topic))
  }
  it("comforts whoever has lost somebody, however they say it", async () => {
    await same(["my mom passed away", "my dad is gone", "wala na si papa", "wala na akong tatay", "loss of my father", "i lost my best friend", "namatay po ang lola ko", "patay na aso ko", "Jesus, my mom died"], "grief")
  })

  it("is glad with whoever passed, and has something for whoever didn't", async () => {
    await same(["my brother passed the board exam", "my kuya passed the entrance exam in up", "nakapasa ako sa exam", "i found a job"], "thankful")
    await same(["i failed my exam", "i failed again", "bumagsak ako"], "failure")
    await same(["losing my temper with my mom"], "anger")
    await same(["i lost my job"], "provision")
  })

  it("knows that missing somebody isn't grief, above all when they work abroad", async () => {
    await same(["miss ko na si lola", "i miss my mom"], "i miss you")
    await same(["i miss my mom she is in dubai", "miss ko na si mama nasa hong kong sya", "my dad is gone to saudi"], "ofw")
  })

  it("prays with whoever is sick, or has somebody in the hospital", async () => {
    await same(["i am sick", "nasa ospital si papa", "sana gumaling si papa", "chemo", "stroke", "recovery"], "healing")
  })

  it("is about nobody of theirs when it's a story from the Bible", async () => {
    expect(await about("jairus daughter died")).toBeNull()
    expect(await about("death of the firstborn son")).toBeNull()
  })

  it("isn't somebody they've lost when they have nobody", async () => {
    await same(["walang kaibigan", "no friends"], "lonely")
    await same(["walang asawa"], "single")
  })
})

describe("somebody who is hurt", () => {
  it("is comforted first, whatever else it's about", async () => {
    for (const [typed, topic] of [["my baby is sick", "healing"], ["school bullying", "bullying"], ["church hurt", "hurt"], ["hiwalay na parents ko", "divorce"], ["hiwalay na kami ng asawa ko", "divorce"], ["i had an abortion", "abortion"]]) {
      expect(await about(typed), typed).toEqual(await about(topic))
    }
    // Neither a child nor whoever had to leave needs to hear "let man not separate" before that.
    expect((await about("divorce"))![0]).toBe("Psalm 34:18")
    expect(await about("abortion")).toEqual(["Psalm 34:18", "1 John 1:9", "Romans 8:1", "Isaiah 41:10"])
    for (const typed of ["verse for my daughter", "verse for my son", "teen pregnancy", "unplanned pregnancy"]) expect((await about(typed))?.length, typed).toBeGreaterThan(2)
  })
})

describe("a day of the year", () => {
  it("has its verses however it's written, and in any year", async () => {
    const [newYear, birthday] = await Promise.all([about("new year"), about("birthday")])
    for (const typed of ["new year's", "new years verse", "new year's eve", "happy new year 2027", "verse for 2027", "theme verse for 2027", "word for the year 2028", "media noche"]) expect(await about(typed), typed).toEqual(newYear)
    for (const typed of ["18th birthday verse", "my 1st birthday", "debut"]) expect(await about(typed), typed).toEqual(birthday)
    // A chapter with that many verses isn't a year.
    expect((await searchBible("2 corinthians 5 17")).topic).toBeUndefined()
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
  for (const typed of [
    "verses about love",
    "Bible verse about love",
    "bible verse love",
    "love bible verses",
    "love verses",
    "love in the Bible",
    "short bible verse about love",
    "popular Bible verses about love",
    "Top 10 bible verses about love",
    "give me a bible verse about love",
    "what does the bible say about love?",
    "what does God say about love",
    "what does Jesus say about love",
    "talata tungkol sa love",
    "ano ang sabi ng Bible tungkol sa love",
    "anong sabi ng Diyos tungkol sa love",
  ]) {
    expect(await searchBible(typed), typed).toMatchObject({ total: love, about: "love" })
  }
  expect((await searchBible("love")).about).toBeUndefined()
  for (const [typed, topic] of [
    ["prayer for exam", "exam"],
    ["bible verse for my exam tomorrow", "exam"],
    ["dasal para sa may sakit", "sick"],
    ["bible verse for my mom who is sick", "sick"],
    ["verse pag malungkot", "sad"],
    ["when you're sad", "sad"],
    ["bible verse for lonely people", "lonely"],
    ["verse for birthday of mama", "birthday"],
    ["kasalanan ba magmura", "cursing"],
    ["how to overcome fear", "fear"],
    ["verse for my sister's birthday", "birthday"],
    ["sad and lonely", "sad"],
    ["prayer and fasting", "prayer"],
  ]) {
    expect(await about(typed), typed).toEqual(await about(topic))
  }
  // A verse may begin like a question.
  expect(await searchBible("what does the LORD require of you")).toMatchObject({ asTyped: true, verses: [{ ref: { book: "MIC", chapter: 6, verse: 8 } }] })
})
