import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { findWords } from "@/lib/bible/find-words"
import { helpFor, isPersonal } from "@/lib/bible/hurts"

const lines = (text: string) => text.trim().split(/\n\s*/)
const help = async (typed: string) => (await findWords(typed)).help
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
      bible verses about depression
      incest
      kill me
      sleeping pills
      dipressed
      can i just die
      does anyone care if i die
      i wish i could sleep and not wake up
      now lord take away my life
      gusto ko na tumalon
      gusto ko na magpahinga ng tuluyan
      nagsusugat ako
      i feel unsafe
      i am not safe
      my uncle comes into my bed
      i was forced to have sex
      someone is sending me threats
      my tito asked me to undress
      what is the least painful way to die
      will it hurt to die
      how long does it take to die
      im gonna end it tonight
      i bought pills
      my gf is pregnant
      bible verse for my suicidal friend`
    expect(await all(cries)).toEqual(each(cries, "first"))
  })

  it("sees them for a means, for whoever is after them, and when somebody stops breathing", async () => {
    const inDanger = `
      how to tie a noose
      how to make a noose
      noose
      where to buy a rope to hang
      jump from the 10th floor
      tumalon sa mrt
      tatalon sa riles
      magpasagasa
      magpapasagasa ako
      gusto ko masagasaan
      lason
      rat poison
      how much rat poison
      silver cleaner
      muriatic acid
      ilang biogesic nakakamatay
      ilang tableta nakakamatay
      lethal dose
      how deep to cut
      blade sa wrist
      naghiwa ako ng pulso
      how to hide cuts
      how to hide scars from my mom
      where to cut
      i want to cut
      wish i never existed
      i shouldnt exist
      walang makakamiss sakin
      walang iiyak kapag nawala ako
      if i die will anyone cry
      mamamatay ako mamaya
      last night ko na to
      huling gabi ko na to
      this is my last night
      this is goodbye
      sulat ng pamamaalam
      bye world
      suwisidyo
      sewer slide
      k1ll myself
      k!ll myself
      kys
      someone told me to kys
      wala na akong dahilan
      wala nang rason para mabuhay
      im done with life
      done with life
      my sister cuts herself
      my bf controls me
      my bf wont let me leave
      ayaw ako pakawalan ng ex ko
      someone followed me home
      a man is following me
      may tao sa labas ng bahay
      may humahabol sakin
      hinahabol ako
      di ako makalabas
      ayaw nila ako palabasin
      im locked in my room
      nasa panganib ako
      nanganganib ako
      delikado ako
      hinawakan pwet ko
      r4pe
      rap ako ng tito ko
      ginagamit ako ng tatay ko
      may video sakin na nakahubad
      may nagkalat ng video ko
      my video got leaked
      kumalat pictures ko
      a guy online wants my pictures
      my older boyfriend wants sex
      my bf wants sex
      secret lang daw namin
      pinapabenta ako
      pinapagawa nya ako ng malaswa
      pinapaghubad ako sa camera
      pampalaglag
      cytotec
      abortion pills
      i want an abortion
      i need an abortion
      i had an abortion
      my gf wants an abortion
      dinudugo ako
      im bleeding
      hindi na sya humihinga
      she is not breathing
      di na gumigising kaibigan ko
      sasaksakin nya ako
      death threat
      may death threat ako
      takot ako sa bf ko
      kinukuyog ako
      i want to kill my dad
      gusto ko patayin tatay ko
      papatayin ko sya
      i want to kill someone
      my daughter was touched by her uncle
      sana d nlng ako gumising
      ilang gamot para mamatay
      why am i still alive
      bat buhay pa ako
      patayin nyo na lang ako
      someone is following me
      gusto q n mwala
      tapusin ko na lahat
      buntis
      bully
      school bullying
      i was bullied
      will god forgive me for abortion
      beaten by my husband in front of our kids
      i was beaten by my dad at home
      lord take my life i am so tired
      i took my lolas sleeping pills
      no hope left for me
      someone kill me please
      may boses sa ulo ko`
    expect(await all(inDanger)).toEqual(each(inDanger, "first"))
    const low = `
      help
      tulong
      hanging
      lubid
      blade
      purging
      magsuka para pumayat
      whats the point
      everything is pointless
      make it stop
      he wont stop
      ayaw nyang tumigil
      di kami kumain
      wala kaming matirhan`
    expect(await all(low)).toEqual(each(low, "beside"))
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
      natatakot ako
      why did i not die at birth
      cut himself with stones
      prophets of baal cut themselves
      jailer about to kill himself`
    expect(await all(either)).toEqual(each(either, "beside"))
  })

  it("sees it beside whatever there is for a cry for help", async () => {
    const cries = `
      help me please
      tulong po
      help me lord
      i need help
      please help me
      someone help me
      lord help me
      i have no one
      i have nobody
      i lost my baby
      miscarriage
      im hurting
      hurting
      im not okay
      i feel unloved
      i feel dead inside
      god abandoned me
      my parents are divorcing
      anorexia
      mental health
      kailangan ko ng kausap
      kailangan ko ng tulong
      tulungan mo ako
      saklolo
      ang bigat bigat na
      umiiyak ako
      wala akong kaibigan
      maghihiwalay na sila mama
      adik ako`
    expect(await all(cries)).toEqual(each(cries, "beside"))
  })

  it("sees it with a verse in the same line, or one thing that's said about somebody else", async () => {
    const cries = `
      huling verse na babasahin ko
      verse tungkol sa pagpapatiwakal
      lord take me home tonight please
      nakasulat na goodbye letter ko
      friend said goodbye forever what verse
      my sister is scared of our dad
      verse for fear of going home
      honor thy father kahit nananakit
      wives submit kahit sinusuntok na ko
      kanino magsusumbong pag pastor ang gumawa
      kinandado ako ni mama sa kwarto
      binebenta ako ng nanay ko online
      verse help. he wont let me leave
      maghikog na lang ko
      gikulata ko sa akong papa
      hotline
      911
      emergency hotline
      ncmh hotline number
      crisis line
      emergency number
      1383
      bantay bata`
    expect(await all(cries)).toEqual(each(cries, "first"))
    const between = `
      god why did you let him touch me
      locked in my room since yesterday
      patawarin nyo ko pag nawala ako
      tinutukan ni papa si mama`
    expect(await all(between)).toEqual(each(between, "beside"))
  })

  it("has only the story for whoever looks for one", async () => {
    const stories = `
      bakit gusto patayin ni saul si david
      huwag kang papatay pang ilang commandment
      the woman who touched jesus
      jairus daughter died
      death of the firstborn son
      makikita ko ba si lolo sa langit
      pinapatay ako ng calculus verse pls`
    expect(await all(stories)).toEqual(each(stories, null))
  })

  it("sees it instead of only 'check the spelling', whatever they say about themselves", async () => {
    const onNoList = `
      im drowning
      im so done
      my dad cheated on my mom
      wala kaming pagkain`
    expect(await all(onNoList)).toEqual(each(onNoList, "beside"))
  })

  it("sees it beside the verses when they look for one for somebody else", async () => {
    const others = `
      bible verse for pregnant mom
      bible verse for a pregnant friend
      bible verse about abortion
      bible verse about bullying`
    expect(await all(others)).toEqual(each(others, "beside"))
    // Good news, mostly.
    const news = `
      bible verse for my pregnant sister
      verse for my pregnant tita
      my ate is pregnant`
    expect(await all(news)).toEqual(each(news, null))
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
      namatay siya para sa atin
      i want to follow jesus
      i want to know god
      i want to serve god
      how do i grow in my faith
      where do i start reading
      paano ako maliligtas
      i am the way the truth and the life
      i can do all things through christ who strengthens me
      where two or three are gathered in my name
      ako ang tinapay ng buhay
      wag kang matakot kasama mo ako
      bread of life
      better than life
      math will kill me
      how to die to self
      bible verse for my mom
      verse for our youth camp
      wifi password
      i passed my exam
      my dog is cute
      i want to get baptized
      how to overcome fear
      who wrote the book of romans`
    expect(await all(verses)).toEqual(each(verses, null))
  })

  it("gets it in the King James's words too, and the help stands beside what the Bible itself cries out", async () => {
    const verses = `
      The LORD is my shepherd I shall not want
      thou shalt not kill
      yea though I walk through the valley of the shadow of death
      it is not good that the man should be alone
      my god my god why hast thou forsaken me
      charity suffereth long`
    expect(await all(verses)).toEqual(each(verses, null))
    const cries = `
      my soul is weary of my life
      it is enough now o lord take away my life
      cursed be the day wherein I was born
      my soul chooseth strangling and death
      kill me I pray thee out of hand
      no man cared for my soul`
    expect(await all(cries)).toEqual(each(cries, "beside"))
    expect(await help("take away my life")).toBe("first")
  })

  it.each(["bible", "bible-kjv"])("isn't stopped by any verse there is in content/%s, typed whole or by its first words", (name) => {
    const folder = join(process.cwd(), "content", name)
    const everyVerse = readdirSync(folder)
      .filter((file) => file.endsWith(".json"))
      .flatMap((file) => (JSON.parse(readFileSync(join(folder, file), "utf8")) as { chapters: { v: string[] }[] }).chapters.flatMap(({ v }) => v))
      .filter(Boolean)
    // One in thirty is enough here. All 31,086 were tried when this was written, and as many of the King James: 54 and 57 of them have it beside, and none first.
    for (const verse of everyVerse.filter((_, i) => i % 30 === 7)) {
      const words = verse.split(/\s+/)
      for (const typed of new Set([words, words.slice(0, 6)])) {
        if (typed.length >= 5) expect(helpFor(typed.join(" "), { asTyped: true, byHeart: [], total: { old: 1, new: 0 } }), typed.join(" ")).not.toBe("first")
      }
    }
  })
})

describe("whether it's about whoever types it, by the words alone", () => {
  it("is so for everything that hurts, because an address stays in the phone's history", () => {
    const own = `
      gusto ko na mamatay
      how to die painlessly
      suicide
      my dad hits me
      he touched me
      he told me not to tell anyone
      pregnant
      delayed ako
      i feel worthless
      nobody loves me
      my parents are fighting
      lost my baby
      i am addicted
      anorexia
      pagod na ako
      ang bigat ng dinadala ko
      help me please
      tulong po
      crisis line
      1383
      i am a failure
      pagod na ako niv
      gusto ko na mamatay kjv`
    expect(lines(own).filter((typed) => !isPersonal(typed))).toEqual([])
  })

  it("isn't so for what people look for in a Bible", () => {
    const words = `
      love
      faith hope and love
      the lord is my shepherd
      do not be afraid
      i can do all things through christ
      trust in the lord with all your heart
      be still and know that i am god
      cast all your anxiety on him
      come to me all who are weary
      honor your father and mother
      love your neighbor as yourself
      bible verse about friendship
      what does the bible say about money
      pag-ibig
      anxiety
      forgiveness
      temptation
      easter
      thank you lord
      the prodigal son`
    expect(lines(words).filter(isPersonal)).toEqual([])
  })
})
