import { describe, expect, it } from "vitest"
import { MOST_LETTERS, MOST_LETTERS_TO_LEADERS, problemWith, saysHowToReachThem, tidy } from "@/lib/prayer-words"

/** One a line, the way people really type them. */
const lines = (text: string) => text.trim().split(/\n\s*/)

describe("what may be in a prayer", () => {
  it("is anything people pray for, digits too", () => {
    const fine = lines(`
      For my exam in Grade 10 on Dec 28.
      John 3:16 and Psalm 119:105-112 po, thank you Lord!
      Psalm 119 105-112
      Sana makabayad kami ng 25,000 pesos bago mag 12/28/2026.
      We need 1500000 for the operation.
      Enrollment for SY 2025-2026, batch 2019 2020
      My brother was born 12-28-2026 at 3.2 kilos.
      Interview at 10:30 AM, 2nd floor, room 304
      Gumaling na po siya.Thank you Lord!Amen.
      Meeting @ 6pm, pray for peace.
      5 of us are sick: 3 kids, 2 adults (ages 7, 9, 12, 38, 41).
      Text messages from my papa stopped. Please pray for him.
      My facebook is hacked, please pray I get it back
      Messenger is down and I miss my mom
      Ages 9, 12, 15 and 17, and 9 10 11 12 13 more
      Meet me at the cross, Lord
      Exam bukas @ school, 8am
      Nasa ospital @ Marikina si lola
      Score ko po 85 90 92 88 91, sana umangat pa
      BP ni papa 140 135 128 150 this week
    `)
    for (const words of fine) expect(problemWith(tidy(words)), words).toBeNull()
  })

  it("isn't a way to reach anyone", () => {
    const refused = {
      link: lines(`
        look here https://example.com/me
        www.example.org
        facebook.com/juan
        FB.COM
        m.me/juan
        add me: discord.gg/abc123
        bit.ly/abc
        chat.whatsapp/xyz
      `),
      email: lines(`
        write me at juan.cruz@example.com
        JUAN@EXAMPLE.PH
        juan@gmail
        juan at gmail dot com
      `),
      "name with the @": lines(`
        ig ko @juan_23
        (@juan) lang po
        @kyla
        @ kyla on tiktok
        ig: kyla_15
        my ig is kyla.evangelista
        discord: kyla#1234
        add me on fb Kyla Evangelista
        message me on messenger, Juan Dela Cruz
      `),
      "phone number": lines(`
        text me 09171234567
        0917 123 4567
        0917-123-4567
        +63 917 123 4567
        (0917) 123.4567
        917 123 4567
        call 8123 4567
        81234567
        (02) 812-3456
        123-4567
        0 9 1 7 1 2 3 4 5 6 7
        0917/123/4567
        0917_123_4567
        0917,123,4567
        0917*123*4567
        ０９１７１２３４５６７
      `),
    }
    for (const [what, list] of Object.entries(refused)) {
      for (const words of list) expect(problemWith(tidy(words)), words).toMatch(`take out the ${what}`)
    }
  })

  // Someone in danger who leaves her number wants to be called, and nobody else reads it.
  it("may be a way to reach them when it's serious and only for the leaders, and longer than on the wall", () => {
    const words = "Sinasaktan po ako ni papa. Please call me po 0917 555 0470"
    expect(problemWith(words)).toMatch("phone number")
    expect(problemWith(words, { toLeaders: true })).toBeNull()
    expect(problemWith("a".repeat(MOST_LETTERS_TO_LEADERS), { toLeaders: true })).toBeNull()
    expect(problemWith("a".repeat(MOST_LETTERS_TO_LEADERS + 1), { toLeaders: true })).toMatch("1 letter shorter")
    expect(problemWith("", { toLeaders: true })).toMatch("Write something first")
    expect([words, "ig ko @kyla_15", "kyla@example.com", "Sinasaktan po ako ni papa"].map(saysHowToReachThem)).toEqual([true, true, true, false])
  })

  it("can't hide a link or a number behind letters nobody sees", () => {
    expect(problemWith(tidy("example\u200b.com"))).toMatch("link")
    expect(problemWith(tidy("0917\u2060123\u200b4567"))).toMatch("phone number")
    expect(problemWith(tidy("0917\u200d123\u200d4567"))).toMatch("phone number")
  })

  it("is at least a word, and no longer than what fits", () => {
    expect(problemWith(tidy(" \n\t "))).toMatch("Write something first")
    expect(problemWith("a".repeat(MOST_LETTERS))).toBeNull()
    expect(problemWith("a".repeat(MOST_LETTERS + 25))).toMatch("25 letters shorter")
  })

  it("keeps its lines, without the empty ones people leave", () => {
    expect(tidy("  For my mama.  \r\n\r\n\r\n\r\n  And  my\u00a0papa. ")).toBe("For my mama.\n\nAnd my papa.")
    // A family in one emoji is held together by a letter that can't be seen either.
    expect(tidy("👨‍👩‍👧")).toBe("👨‍👩‍👧")
  })
})
