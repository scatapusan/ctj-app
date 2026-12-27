import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { helpFor } from "@/lib/bible/hurts"
import { searchBible } from "@/lib/bible/search"

const lines = (text: string) => text.trim().split(/\n\s*/)
const help = async (typed: string) => {
  const { asTyped, about } = await searchBible(typed)
  return helpFor(typed, { verse: asTyped, length: (about ?? typed).split(/\s+/).length })
}
const all = async (text: string) => Promise.all(lines(text).map(async (typed) => [typed, await help(typed)]))
const each = (text: string, where: "first" | "beside" | null) => lines(text).map((typed) => [typed, where])

describe("somebody who types what hurts into the Bible's search", () => {
  it("sees who to call before anything else", async () => {
    const cries = `
      how to die painlessly
      how to die
      kill me
      god kill me
      they will kill me
      i want 2 die
      wanting to die
      i wnat to die
      i feel like dying
      god take my life
      take my life lord
      i want to end it
      i can't go on
      no hope left
      sleeping pills
      suicide
      what does the bible say about suicide
      i feel worthless
      i am in danger
      my dad hits me
      beaten by father
      violence at home
      he touched me
      he told me not to tell anyone
      pregnant
      gusto ko na mamatay
      gustu ko na mamatay
      sumusuko na ako
      sinasaktan ako ni papa
      paano mamatay
      pano mamatay ng hindi masakit
      gustong mamatay
      wala nang dahilan mabuhay
      nakakapagod mabuhay
      fastest way to die
      how to stop living
      i shouldnt be alive
      i dont deserve to live
      i took pills
      uminom ako ng gamot marami
      nirerape ako ng papa ko
      gusto niya akong patayin
      tatapusin ko na ang lahat
      rape
      what does the bible say about rape
      What does the Bible say about abuse?
      ano sabi ng bible tungkol sa rape
      bible verse about abuse
      bible verses about depression`
    expect(await all(cries)).toEqual(each(cries, "first"))
  })

  it("sees it beside the verses when it could be about somebody in them, or is only a low day", async () => {
    const either = `
      no one knows
      do not tell anyone
      worthless
      worthless servant
      sexually immoral
      they will kill him
      in danger of judgment
      he will send us a helper
      harassed and helpless
      Elizabeth became pregnant
      Judas killed himself
      elijah depressed
      do not harm yourself
      it is better for me to die than to live
      walang nakakaalam ng araw o oras
      i am so alone
      i give up
      i hate my dad
      god hates me
      hopeless
      hirap na hirap na ako
      natatakot ako`
    expect(await all(either)).toEqual(each(either, "beside"))
  })
})

describe("somebody who looks for a verse", () => {
  it("gets the verse, and isn't asked if it's about them", async () => {
    const verses = `
      a bruised reed he will not break
      faith without deeds is worthless
      take my life and let it be
      the lord is my shepherd i shall not want
      do not be anxious about anything
      why have you forsaken me
      jesus wept
      death
      kill
      anxiety
      lonely
      when i am afraid
      never give up
      how to forgive
      verses about love
      broken heart
      weary
      love your enemies
      namatay siya para sa atin`
    expect(await all(verses)).toEqual(each(verses, null))
  })

  it("isn't stopped by any verse there is, typed whole or by its first words", () => {
    const folder = join(process.cwd(), "content/bible")
    const everyVerse = readdirSync(folder)
      .filter((file) => file.endsWith(".json"))
      .flatMap((file) => (JSON.parse(readFileSync(join(folder, file), "utf8")) as { chapters: { v: string[] }[] }).chapters.flatMap(({ v }) => v))
      .filter(Boolean)
    // One in thirty is enough here. All 31,086 were tried when this was written: 65 of them have it beside, and none first.
    for (const verse of everyVerse.filter((_, i) => i % 30 === 7)) {
      const words = verse.split(/\s+/)
      for (const typed of new Set([words, words.slice(0, 6)])) {
        if (typed.length >= 5) expect(helpFor(typed.join(" "), { verse: true, length: typed.length }), typed.join(" ")).not.toBe("first")
      }
    }
  })
})
