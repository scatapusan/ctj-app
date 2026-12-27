import { describe, expect, it } from "vitest"
import type { ChapterText } from "@/lib/bible/text"
import { readPassage } from "@/lib/bible/text"
import { formatRefs, parseRefs } from "@/lib/bible/refs"
import { DAILY_VERSES, verseOfTheDay } from "@/lib/studies/daily-verse"
import { PLANS } from "@/lib/studies/plans"
import { SERIES_ABOUT, STARTERS } from "@/lib/studies/starters"
import { addDays } from "@/lib/manila"

/** Every stretch it names is really in the Bible, and it's written the way the app writes them. */
async function read(passage: string): Promise<ChapterText[]> {
  const refs = parseRefs(passage)
  expect(refs, passage).not.toBeNull()
  expect(formatRefs(refs!), passage).toBe(passage)
  const parts = await Promise.all(refs!.map((ref) => readPassage(ref)))
  expect(parts, passage).not.toContain(null)
  return parts.flat() as ChapterText[]
}

/** Verse numbers don't care about sentences. Something to learn by heart should be whole ones. */
const WHOLE = /^[“‘]?[A-Z].*[.!?][’”)]*$/

const wordsIn = (parts: ChapterText[]) => parts.flatMap((part) => part.verses).map((verse) => verse.text).join(" ")

describe("the ready-made lessons", () => {
  it("are complete, and nothing is there twice", async () => {
    const slugs = STARTERS.map((lesson) => lesson.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const lesson of STARTERS) {
      expect(lesson.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(SERIES_ABOUT[lesson.series], lesson.series).toBeTruthy()
      expect(lesson.questions.length, lesson.slug).toBeGreaterThanOrEqual(5)
      for (const text of [lesson.title, lesson.bigIdea, lesson.opener, lesson.liveIt, lesson.prayer, lesson.leaderNotes, ...lesson.questions]) {
        expect(text?.trim(), lesson.slug).toBeTruthy()
        // Letters the app's font doesn't have, or that nobody types.
        expect(text, lesson.slug).not.toMatch(/[‘’“”–—…•]/)
      }
    }
  })

  it("name passages that can be read, short enough for one evening", async () => {
    for (const lesson of STARTERS) {
      const words = wordsIn(await read(lesson.passage)).split(" ").length
      expect(words, lesson.slug).toBeGreaterThan(40)
      expect(words, lesson.slug).toBeLessThan(750)
      const verse = wordsIn(await read(lesson.memoryVerse!))
      expect(verse.length, lesson.slug).toBeLessThan(330)
      expect(verse, lesson.slug).toMatch(WHOLE)
    }
  })

  it("only point at verses that are in the passage", async () => {
    for (const lesson of STARTERS) {
      const refs = parseRefs(lesson.passage)!
      const inside = (verse: number) =>
        refs.some((ref) => ref.verse === null || (verse >= ref.verse && verse <= (ref.toChapter > ref.chapter ? 200 : ref.toVerse!)))
      for (const question of [...lesson.questions, lesson.liveIt!]) {
        // "John 10:28" and "1 John 5:11" say where they are. "verse 28" has to be in what was read.
        for (const [, first, second] of question.matchAll(/verses? (\d+)(?: (?:and|to) (\d+))?/g)) {
          for (const verse of [first, second].filter(Boolean)) expect(inside(Number(verse)), `${lesson.slug}: ${question}`).toBe(true)
        }
      }
    }
  })
})

describe("the reading plans", () => {
  it("go through passages that exist, with something to think about each day", async () => {
    expect(new Set(PLANS.map((plan) => plan.slug)).size).toBe(PLANS.length)
    for (const plan of PLANS) {
      for (const day of plan.days) {
        await read(day.passage)
        expect(day.ask, day.passage).toMatch(/\?$/)
      }
    }
    expect(PLANS.find((plan) => plan.slug === "mark")!.days).toHaveLength(16)
    expect(PLANS.find((plan) => plan.slug === "john")!.days).toHaveLength(21)
    expect(PLANS.find((plan) => plan.slug === "the-big-story")!.days).toHaveLength(30)
  })
})

describe("the verse of the day", () => {
  it("is short, whole and real", async () => {
    expect(new Set(DAILY_VERSES).size).toBe(DAILY_VERSES.length)
    for (const ref of DAILY_VERSES) {
      const text = wordsIn(await read(ref))
      expect(text.length, `${ref}: ${text}`).toBeLessThan(300)
      expect(text, ref).toMatch(WHOLE)
    }
  })

  it("goes through all of them before it says one again", () => {
    const seen = Array.from({ length: DAILY_VERSES.length }, (_, i) => verseOfTheDay(addDays("2026-12-26", i)))
    expect(new Set(seen).size).toBe(DAILY_VERSES.length)
    expect(verseOfTheDay("2025-06-01")).toBeTruthy()
  })
})
