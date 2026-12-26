import { describe, expect, it } from "vitest"
import { MOST_LETTERS, problemWith, soundsSerious, tidy } from "@/lib/prayer-words"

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
      `),
      "name with the @": lines(`
        ig ko @juan_23
        (@juan) lang po
        @kyla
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
      `),
    }
    for (const [what, list] of Object.entries(refused)) {
      for (const words of list) expect(problemWith(tidy(words)), words).toMatch(`take out the ${what}`)
    }
  })

  it("can't hide a link or a number behind letters nobody sees", () => {
    expect(problemWith(tidy("example\u200b.com"))).toMatch("link")
    expect(problemWith(tidy("0917\u2060123\u200b4567"))).toMatch("phone number")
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

describe("what sounds serious", () => {
  const isSerious = (text: string) => expect(lines(text).filter((words) => !soundsSerious(words))).toEqual([])
  const isFine = (text: string) => expect(lines(text).filter(soundsSerious)).toEqual([])

  it("is wanting to hurt oneself, in English", () => {
    isSerious(`
      I want to kill myself
      Sometimes I just want to die.
      i wanna die
      I don't want to live anymore
      I dont even want to be here anymore.
      I've been thinking about suicide
      suicidal thoughts again
      I have been cutting myself again and nobody knows
      I started cutting.
      I hurt myself when I'm sad
      I wish I was never born
      I wish I could disappear
      everyone would be better off without me
      It would be better if I was dead
      There's no reason to live
      I don't see any point in living.
      I'm so tired of living
      I can't do this anymore
      I can't take it anymore, Lord
      I want to end it all
      I'm thinking of ending my life
      she took her own life last year and I miss her
      My best friend wants to kill herself. Please pray for her.
      I hate myself
      I feel so hopeless
      Please pray for my depression.
      I hope I don't wake up tomorrow
      I want to go to sleep and never wake up
      i want to jump off the bridge
      This is my last prayer.
      I hear voices telling me to do it
      I can't take this pain anymore
      I just want the pain to stop
      nobody would care if I died
      Why was I even born
      I feel like a burden
      I took a lot of pills last night
      Lord, take me now
      kms
    `)
  })

  it("is the same in Tagalog and Taglish", () => {
    isSerious(`
      Gusto ko nang mamatay
      Gusto ko na pong mamatay
      sana mamatay na lang ako
      sana ako na lang ang namatay
      ayoko nang mabuhay
      Ayaw ko na pong mabuhay.
      Naiisip ko pong magpakamatay
      magpapakamatay na ako
      Nagpakamatay po ang pinsan ko.
      Naglalaslas po ako, walang nakakaalam
      gusto kong magbigti
      Hindi ko na kaya
      Di ko na kaya, Lord.
      Hindi ko na po talaga kaya
      Pagod na pagod na ako sa buhay
      Walang kwenta ang buhay ko
      wala akong silbi
      Gusto ko nang sumuko
      susuko na ako
      sana hindi na ako magising
      Gusto ko na lang mawala
      Mawala na lang sana ako
      sinasaktan ko ang sarili ko
      tapusin ko na lang ang buhay ko
      I want to die na talaga, pagod na ako
      nagsu-suicide na naman siya
      Ayoko na sa mundong ito
      na-depress po ako
      gusto ko na lang matulog at hindi na magising
      wala na akong ganang mabuhay
      mas mabuti pa kung patay na ako
      bakit pa ba ako ipinanganak
      pabigat lang ako sa pamilya ko
      Kunin Niyo na lang po ako, Lord
    `)
  })

  it("is being hurt by someone", () => {
    isSerious(`
      My dad hits me when he's drunk
      my stepfather touches me at night
      He keeps hurting me and I'm scared of him
      My uncle touched me and said not to tell anyone
      I was raped
      My cousin molested me when I was little
      my boyfriend beats me up
      My papa beats my mama every night
      They're bullying me at school
      I'm being bullied
      Someone is blackmailing me with my pictures
      He says he will spread my photos
      he threatened to kill me
      I'm afraid to go home
      I don't feel safe at home
      We are not safe in our house
      My mom kicked me out
      abusive po ang tatay ko
      Our leader keeps touching me
      I ran away from home
      binubugbog po ako ng tatay ko
      Sinasaktan ni papa si mama
      sinasaktan niya po ako
      Hinipuan ako ng tito ko
      ginahasa po ako
      inaabuso po kami
      natatakot na akong umuwi
      Takot po ako kay papa
      Pinalayas po ako sa bahay
      nabubully ako sa school
      binu-bully po yung kapatid ko
      tinatakot niya ako na ikakalat niya yung pictures ko
      sinampal ako ng papa ko
      papatayin daw niya ako
      My tito keeps coming into my room
      someone took advantage of me
      A man online is asking me for pictures without clothes
      may ginawa po sa akin yung tito ko
      pinagtatawanan nila ako araw-araw
      kinukulong po ako sa kwarto
      nananakit po ang tatay ko
    `)
  })

  it("is still that with slips of the thumb and text-speak", () => {
    isSerious(`
      I want to kil my self
      i wanna die, im suicdal
      sucide
      i want to kill myslef
      GUSTO KO NA MAMATAYYYY
      gus2 ko na mamatay
      gsto q n mamatay
      ayoko n mabuhay
      ayokona mabuhay
      di q na kya
      dko na kaya
      gusto ko ng mamtay
      magpakamtay
      nabubuly aq
      my dad hitts me
      i cant do this any more, i cant do this anymore
    `)
  })

  it("isn't what people say all the time and don't mean", () => {
    isFine(`
      My exam is killing me, please pray!
      This thesis is killing us.
      I'm killing myself studying for the boards
      Patay ako kay mama pag bumagsak ako
      mamamatay na ako sa kaba bukas
      Mamatay-matay po ako sa hiya kanina
      di ko na kaya tong thesis hahaha
      Hindi ko na kaya ang math
      I'm dying to go to the retreat
      I cut myself while cooking, nothing bad, but pray it heals
      He beat me in the quiz bee, help me be happy for him
      I almost died laughing
      They forced me to take nursing
      Natatakot ako sa exam bukas
      Hindi po ako magising nang maaga
    `)
  })

  it("isn't grief, sickness or everyday trouble", () => {
    isFine(`
      My lola died yesterday. Please pray for our family.
      Namatay po ang lolo ko kagabi.
      Ayokong mamatay si mama. Pagalingin Niyo po siya.
      Sana gumaling na siya sa cancer.
      My mama is in the hospital. She's in pain.
      Masakit po ang likod ng papa ko
      nananakit ang ulo ko araw-araw
      gusto ko nang mawala ang sakit ni mama
      gusto ko na mawala yung kaba ko
      Please pray for my anxiety before the recital.
      Hindi ko kaya kung wala Kayo, Lord.
      I'm tired and I need rest.
      Pagod na po ako sa review.
      My parents are fighting about money again.
      My heart hurts since we broke up.
      Pray for my brother's life in Dubai.
      I failed. Help me not to give up.
      Hindi po ako susuko!
      Sana makauwi na si papa galing abroad.
      Bantayan Niyo po kami ngayong gabi.
      Pray for the hungry kids in our barangay.
      I cry every night because I miss my mom
      She's hurting because her lolo died
      My dog was hit by a car
      Nasaktan ang kapatid ko sa basketball
      My father left us when I was five. Help me forgive him.
      Wala po akong ganang kumain
      Help me stop watching porn.
      For safe travel to Baguio
    `)
  })

  it("isn't the way Christians talk", () => {
    isFine(`
      I want to die to myself every day and live for You.
      Lord, take my life and let it be Yours.
      Jesus died for me!
      Namatay si Hesus para sa atin.
      Turuan Niyo po akong mamatay sa sarili ko.
      The message really touched me tonight.
      God touched me during worship.
      Hinawakan ng Diyos ang puso ko
      I want to serve You until the end of my life.
      I can't live without You, Lord.
      I don't want to live without You.
      I want to give up smoking, help me Lord.
      Thank You that nothing can separate us from Your love
      Victory over sin and death!
      I surrender my life to You
      What is Your purpose for my life?
      Jesus carried my burdens
      Take me as I am
      takot po ako sa Diyos
      Huwag Niyo po hayaang mawala ako sa landas
      God saved my life!
      Salamat po sa buhay at kalakasan
      Pray for the persecuted church
    `)
  })

  it("isn't slow, even for the longest prayer", () => {
    const long = "ako po ay na na na po lang talaga gusto ko he she they my dad always really just so ".repeat(8).slice(0, 600)
    soundsSerious("Amen")
    const start = performance.now()
    for (let i = 0; i < 20; i++) soundsSerious(long)
    expect((performance.now() - start) / 20).toBeLessThan(40)
  })
})
