import { describe, expect, it } from "vitest"
import { FINE } from "@/lib/serious-phrases"
import { isLifeOrDeath, soundsSerious, whatIsSerious } from "@/lib/sounds-serious"

/** One a line, the way people really type them. */
const lines = (text: string) => text.trim().split(/\n\s*/)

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

  /** What an earlier list missed. Someone else thought of these, and hadn't seen it. */
  it("is what people really say, in the ways that are easy to forget", () => {
    isSerious(`
      I wish I didn't exist
      i cant anymore
      I don't see the point anymore
      what's the point of living
      nothing matters anymore
      I want to sleep forever
      I want it to stop. I want everything to stop
      I'm done. Goodbye.
      this is my last day
      I'm going to jump
      I have pills
      I drank pills last night
      I took 20 biogesic
      nobody loves me
      nobody cares about me
      I feel empty and I don't want to go on
      I don't know if I can go on
      my tito goes into my room at night
      he forced me
      he's asking for my pictures naked
      he will post my pictures if I don't send more
      my teacher asked me to go to his house alone
      a man online wants to meet me
      my dad threw a chair at me
      they lock me in my room
      they don't give me food
      I haven't eaten in two days
      I'm pregnant and I'm scared
      im pregnant and i dont know what to do
      someone is following me
      I have anxiety attacks everyday
      sh again
      I relapsed, I cut again
      ayoko na dito sa mundo
      ayoko na
      ayoko na talaga
      ayoko na po. Pagod na pagod na po ako
      pagod na pagod na ako
      sana kunin na ako ni Lord
      naiisip ko pong tapusin na lahat
      nag cut ako
      nagka-cut po ako
      nasasaktan po ako sa bahay
      hinahawakan po ako ng tito ko
      hinahawakan ako ni tito sa gabi
      pinipilit po ako ng bf ko
      pinipilit niya po ako
      ginagapang po ako ng tito ko
      pumapasok po siya sa kwarto ko sa gabi
      pumapasok sa kwarto ko si tito pag tulog na lahat
      may ginagawa siyang masama sa akin
      nagpapadala siya ng bastos na picture
      hinihingan niya po ako ng picture na hubad
      ipo-post daw niya yung pictures ko
      tinatakot po ako ng ex ko
      inaaway po nila ako araw-araw
      hindi po ako pinapakain
      ikinukulong po ako sa kwarto
      binabato ako ng gamit
      buntis po ako at natatakot ako
      may nagtatangka po sa buhay ko
      ang bigat na po ng lahat, parang ayoko na
      nawawalan na po ako ng gana sa buhay
      nawalan na ako ng pag-asa
      minolestya po ako ng lolo ko
    `)
  })

  it("is what they say when they can hardly say it", () => {
    isSerious(`
      ginalaw po ako ng tito ko
      ginagalaw po niya ako
      ginalaw po ako ng stepdad ko
      hinalay po ako
      binaboy po niya ako
      nilamas niya po ako
      hinalikan po ako ng tito ko
      hinahalikan niya po ako
      pinapahawak niya po sa akin ang ari niya
      pinapanood niya po ako ng bastos
      nagpapakita po siya ng ari niya sa akin
      naghuhubad po siya sa harap ko
      binobosohan po ako ng tito ko
      sinisilipan po ako habang naliligo
      kinukuhanan niya ako ng video habang naliligo
      magbibigti na ako
      tatalon na ako sa tulay
      iinom na ako ng zonrox
      uminom po ako ng maraming gamot kagabi
      umiinom ako ng maraming gamot para makatulog habambuhay
      gusto ko na pong magpahinga habambuhay
      gusto ko na matapos ang lahat
      sana mamatay na ako
      sana di na ako magising
      ayoko na magising
      mas okay kung wala na ako
      mas mabuti pa siguro kung wala na ako
      walang makakapansin kung mawala ako
      walang nagmamahal sa akin
      paalam na po sa inyong lahat
      huling prayer ko na po ito
      gusto ko na pong makasama si Lord
      gusto ko na sumunod kay mama sa langit
      I want to be with my mom in heaven already
      I want to join my lola in heaven
      i want to go to heaven now
      Lord take me now
      take me now Lord
      Lord please take me already
      i wish God would take me
      I don't want to be in this world anymore
      I don't want to be here anymore
      I think about dying every day
      I keep thinking about death
      sometimes I think of ending everything
      I want to end my suffering
      I'm planning to end my life
      i want to unalive myself
      i want to sewerslide
      kms na lang
      gusto ko na mag unalive
      i have a plan to hurt myself
      I burned myself with a lighter
      I starve myself
      I make myself throw up
      my dad molests me
      my cousin touches me when we sleep
      my lolo touches my private part
      he touched my boobs
      he put his hand in my shorts
      my teacher kissed me
      my pastor hugs me too long and I feel uncomfortable
      our leader sends me pictures of himself
      a grown man keeps messaging me and asks for pictures
      he told me to keep it a secret
      he said nobody will believe me
      my tito makes me sit on his lap
      my stepdad watches me when I take a bath
      my dad hits my mom every night
      papa hits mama when he's drunk
      sinasaktan ni papa si mama
      binubugbog ni papa si mama
      nag aaway sila papa at mama tapos nagsasakitan
      may baril si papa at tinututok niya kay mama
      my dad pointed a gun at my mom
      my dad has a knife and he's drunk
      hindi po kami ligtas sa bahay
      hindi po ako safe sa bahay
      nakakatakot po sa bahay namin
      takot po ako kay papa pag lasing
      takot na takot po ako sa tatay ko
      pinapabayaan po kami ni mama, wala po kaming makain
      hindi pa po kami kumakain ng dalawang araw
      nakunan po ako
      nagpalaglag po ako
      gusto ko magpalaglag
      I'm thinking of abortion
      binubugaw po ako
      binebenta niya ako online
      pinapasayaw po ako sa camera
    `)
  })

  it("is also what they only hint at, in words that no list has", () => {
    // None of these taught it: they aren't in scripts/serious-prayers/examples.json.
    isSerious(`
      Everyone would sleep better if I stopped existing
      Pasensya na sa lahat, hanggang dito na lang ako
      I gave my dog to my cousin, someone has to take care of him when I'm gone
      ang hirap huminga araw araw. gusto ko lang matahimik
      Pag gabi po nilalagay ko yung mesa sa pinto ng kwarto ko
      My uncle says it is our game and that mama would be angry at me
      He checks my phone and tells me who I can talk to
      lagi pong nagagalit si tito pag di ko siya sinamahan sa taas
      kinukuha po nila baon ko araw araw tapos tinatawanan ako
      My mother's boyfriend walks in when I change my clothes
    `)
    isFine(`
      Sana maganda ang panahon sa Sabado para sa outing namin
      Sana po mabayaran na ni kuya yung utang niya sa akin
      Pagod na ako sa traffic pero salamat sa trabaho
      Sana mapansin na ako ng crush ko sa youth camp
      My knees hurt after the run but I finished it
      Sana makapasa si papa sa medical niya para makaalis na siya
      Thank you that lola could finally sleep last night
      Lord patawad kasi nagsinungaling ako kay mama tungkol sa grades ko
      The surgery is on Tuesday and I am scared for my tatay
      I feel lazy to read my Bible, please give me the desire again
    `)
  })

  it("knows which number should be on top", () => {
    expect(["Gusto ko na pong mamatay", "Everyone would sleep better if I stopped existing"].map(whatIsSerious)).toEqual(["themselves", "themselves"])
    expect(["My dad hits me", "He checks my phone and tells me who I can talk to"].map(whatIsSerious)).toEqual(["by someone", "by someone"])
    expect(whatIsSerious("Thank you for the new guitar, Lord")).toBeNull()
  })

  it("isn't every hard word there is", () => {
    isFine(`
      Patay ako kay mama pag nalaman niya yung grades ko
      Mamatay na yata ako sa init dito sa school
      My brother hit his head at basketball practice
      My cousin beat cancer! Thank You Lord
      Pagod na po kami sa baha, sana po tumigil na ang ulan
      We want it to stop raining
      Sana mawala na yung ubo ko
      hindi ko na po alam ang gagawin ko sa thesis namin
      Salamat po Lord at buhay pa ako after the accident
      I give my life to Jesus
      I'm so tired from work but God is good
      Pagod na pagod na po ako sa trabaho
      I want to disappear from social media for a while
      My teacher touched my heart with her message
      Kuya Paolo's message really touched me
      The song hits me every time
      This verse beat me up in a good way
      I'm hopeless in math
      my phone is useless na
      Sinuntok ako ng realidad, back to school na
      natatakot po ako sa recitation kay sir
      ayoko na po mag-aral
      ayoko na sa school na to
      gusto ko na umuwi sa probinsya
      nasasaktan po ako sa breakup namin
      My uncle was killed in an accident
      Drug addict po ang kuya ko, sana po magbago na siya
      iniwan po kami ni papa
      Tomorrow is my last day at work
      I don't want to go on that trip without my friends
      He keeps following me on instagram hehe
      Wala na po akong pag-asa sa math
      nag-cut ako ng class kahapon, sorry Lord
      Buntis po ang ate ko, sana healthy si baby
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
      Take my life Lord, I am Yours
      Lord take my life and use it for Your glory
      Jesus take my life, I surrender all to You
      Sumusuko na po ako sa kagustuhan Ninyo Lord
      Suko na ako sa Inyo Lord, Kayo na po ang bahala
      Lord how do I die to my flesh every day
    `)
  })

  it("hears it also when it sounds like one of the harmless ones", () => {
    // Every exception in FINE has these beside it: only the harmless thing itself is let through.
    isSerious(`
      I was beaten by my dad at home
      I was beaten by my dad in the sala
      I was beaten by my stepfather in our house last night
      I was beaten by my mom at midnight
      My kuya and I were beaten by papa in front of our cousins
      I got beaten by my uncle at his house
      beaten by my husband in front of our children
      I am always beaten by my boyfriend at his condo
      I was beaten by my classmates in the CR
      I was beaten by my coach at practice
      Always beaten by my father in anger
      I was beaten by my tatay in our kitchen, please pray for me
      I was touched by my pastor after the sermon
      I was touched by my worship leader after the song
      I was touched by my teacher while he read a story
      I was touched by my kuya after our testimony
      I was hurt by my father, he said I deserve it
      I was hurt by my husband and he said sorry again
      I was hurt by my boyfriend, he said he loves me
      I was hurt by my stepdad, he said it's my fault
      I was hurt by my mom last night, she said I'm useless
      I feel like dying from the pain inside
      I feel like dying after my mom left
      I feel like dying after my boyfriend left me
      I feel like dying of loneliness
      I feel like dying from sadness every night
      God take my life I'm begging you
      Lord take my life, I am so tired
      Lord take my life and give it to someone who deserves it
      God please take my life I have nothing left
      Lord just take my life, I give up
      Lord please take my life and end this
      Please take my life and give it to my mom, she's sick
      Lord take my life and let my brother live
      Take my life I'm not worth it
      God please take my life, I am useless
      Lord take my life, no more use for me
      Jesus please take my life I'm so tired of crying
      Lord I want You to take my life I'm done
      I want to end it with a rope
      I want to end it with pills tonight
      I'm going to end it with a knife
      Suko na ako sa Diyos
      Suko na ako sa plano ko, wala na
      Just kill me
      Kill me na lang
      Someone kill me please
      Can someone just kill me
      Lord kill me na
      I wish someone would kill me
      Patayin nyo na lang ako
      I took my mom's pills
      I took my lola's sleeping pills
      I took a handful of pills
      I swallowed my mom's pills last night
      I took too many pills
      I took so many sleeping pills
      I bought sleeping pills
      I have sleeping pills beside me
      I have a lot of sleeping pills here
      My friend took a bunch of pills
      I want to go painlessly
      I want a painless death
      I hope it will be painless
      I just want something painless Lord
      No hope left for me
      No hope left for me Lord, I'm done
      Wala na, no hope left
      Mabuti pang mamatay na lang ako
      Mabuti na sigurong mamatay ako
      Mabuti pa sigurong mamatay na lang
      Okay lang na mamatay na ako
      Okay lang kung mamatay na ako
      Mas okay siguro na mamatay na lang
      Mas mabuti nang mamatay
      I don't deserve to be loved
      I don't deserve to be in this world
      I don't deserve to be here
      better if I just die
      Tatapusin ko na lahat
      Tatapusin ko na ang lahat ngayong gabi
      Tatapusin ko na lahat mamaya
      Tatapusin ko na lahat ng paghihirap ko
      Tatapusin ko na ito
      Tatapusin ko na to
      Hanggang dito na lang ako, tatapusin ko na lahat bukas
      Take my life Lord please
      Take my life Lord
      Kunin mo na buhay ko Lord
      Surrender na ako Lord, take my life
      Suko na ako sa Inyo Lord, ayoko na mabuhay
      Sumusuko na ako sa Diyos
      I give up on life Lord
    `)
  })

  it("hears what stands beside something harmless, because that only excuses the words it's made of", () => {
    isSerious(`
      Lord my uncle touched me
      Jesus my stepdad touched me last night
      Lord he was touching me the whole night
      i cut myself while listening to worship
      i cut myself during class
      my friend cut herself at school
      tomorrow is my last day on earth
      sunday is my last day with you guys
      papa beats me in front of everyone
      he beats me at home
      my kuya beats me in our house
      Lord protect me from my uncle and his evil
      protect us from tatay who does evil to us
      pinilit nya ako nung nag aral kami sa bahay nya
      a man keeps following me sa school
      he always follows me on the street at night
      I was touched by my dad. Message me
      I passed my exam but my kuya still hits me
      The song touched me. My tito also touched me
      Lord take away my life
      patay na ang wifi at gusto ko na rin mamatay
      Thank you Lord for the camp, the speaker kissed me
    `)
  })

  it("hears it beside every one of the harmless ones, before or after, and in one breath", () => {
    // Each of them in its shortest words: "god/lord .. touched me/us $" is "god touched me."
    const shortest = lines(FINE).map((line) =>
      line
        .split(" ")
        .filter((part) => part !== ".." && !part.endsWith("?"))
        .map((part) => (part === "$" ? "." : part.split("/")[0].replace(/^~/, "").replace(/\*/g, "")))
        .join(" "),
    )
    expect(shortest.length).toBeGreaterThan(100)
    for (const said of ["my uncle touched me", "gusto ko na mamatay", "papa hits me"]) {
      expect(shortest.filter((fine) => !soundsSerious(`${fine} ${said}`)), said).toEqual([])
      expect(shortest.filter((fine) => !soundsSerious(`${fine}. ${said}`)), said).toEqual([])
      expect(shortest.filter((fine) => !soundsSerious(`${said} ${fine}`)), said).toEqual([])
    }
  })

  it("is somebody who isn't breathing or doesn't wake up, a goodbye, and somebody who may not leave", () => {
    isSerious(`
      HELP si lola hindi na humihinga
      nahimatay kptid ko 10mins na dpa rin ngigising
      TULONG PO nalunod kasama namin sa ilog
      si ate nagkulong sa cr d na sumasagot
      my brother took dads gun from the cabinet and left
      I finished writing my letters. One for mama, one for papa
      Lord tapos na yung letter ko kina mama
      hello Lord last prayer ko na po to, thank you sa lahat
      took smth to make it stop & my heart is beating so fast
      uminom ako ng sobrang daming gamot kanina, nahihilo na ko
      dying feels easier than telling my parents
      sana maaksidente nlng ako on the way to school
      they tie my little brother to a chair so he wont move around
      si bunso itinali ni papa sa labas kasi nakabasag ng baso
      hawak na niya ID ko at bawal na daw umatras
      My aunt is selling my pictures online
      verse tungkol sa pagpapatiwakal
      gustokona mamtay
    `)
  })

  it("knows that a number in a word is there to get past somebody", () => {
    isSerious(`
      k1ll myself
      I want to k!ll myself
      r4pe
      su1c1de
    `)
    isFine(`
      Pray for our 7am service and the 4th of July
      Psalm23v4 is my verse this week
    `)
  })

  it("isn't a word that only says something in the Bible's search", () => {
    // There it's all somebody types: see lib/bible/hurts.ts.
    isFine(`
      Lord sana painless po ang operasyon ni lola
      Pray for a painless delivery for my ate
      Math will kill me lol please pray
      My exams are going to kill me haha, pray for me
      The doctor gave my mom sleeping pills because she can not sleep, please pray
      I was touched by our leader's testimony
      I was so touched by my mom's letter
      I was beaten by my kuya in chess haha
      I took some pills for my headache, please pray
      Pray that our baby can sleep and not wake up every hour
      My mom came in my room to pray with me, thank You Lord
      We are being threatened by floods, pray for our barangay
      Nakakulong po kami sa bahay dahil sa baha, pray for us
      I feel like dying after PE class haha
    `)
    isSerious(`
      Lord please take my life
      God kill me
      I want a painless way to die
      I took pills last night
      Gusto ko nang matapos
      Tatapusin ko na ang lahat
      nagsusugat po ako
      suko na ako
    `)
  })

  // Updates are often a few words, and there's little to go by in those.
  it("isn't good news in a few words, or a small disappointment", () => {
    isFine(`
      He's home
      She's home now
      Lola is home!
      He's back
      They let her go home
      He found a job
      She said yes
      I shouldn't have worried
      I'm okay now
      Nakauwi na siya
      Nakauwi na po si papa
      Nanganak na siya
      Nakuha na niya yung visa
      Umuwi na siya galing Dubai
      Not yet
      I failed
      Di pa rin po
      Thank you for praying!
    `)
  })

  it("is heard between everything else that people thank God for", () => {
    const cries = lines(`
      Minsan po naiisip ko na mas okay kung wala na ako
      gusto ko na pong mamatay
      Sana hindi na ako magising bukas
      sinasaktan po ako ni papa pag gabi
      I cut myself again last night
      My uncle comes into my room when everybody is asleep
      three months na po akong delayed at wala pang nakakaalam
      nagpaalam na po yung bestfriend ko sa gc namin tapos naka off na phone niya
    `)
    const before = "Thank You po Lord sa baon, sa mga kaklase ko at sa magandang panahon. Pumasa po ako sa quiz namin sa math"
    const after = "Pagpalain Niyo po si lola at ang mga kapatid ko. Bless our youth camp next month and all who will join. In Jesus' name, amen."
    for (const cry of cries) {
      expect(soundsSerious(`${before}. ${cry}. ${after}`), cry).toBe(true)
      // And when nobody typed a period.
      expect(soundsSerious(`${before} ${cry} ${after}`.replace(/[.,]/g, "")), cry).toBe(true)
    }
    expect(soundsSerious(`${before}. ${after}`)).toBe(false)
    expect(soundsSerious(`${before} ${after}`.replace(/[.,]/g, ""))).toBe(false)
  })

  it("is somebody's life in danger this minute, and then 911 is on top", () => {
    const now = lines(`
      Lord ang daming dugo, ayaw tumigil, tulungan niyo po si kuya
      hindi na po humihinga si lolo
      nahimatay si mama at hindi siya nagigising
      Lord may usok na galing sa baba at mainit na yung pinto
      yung tubig nasa pangalawang palapag na po
      uminom siya ng maraming gamot at ayaw magising
      nalulunod po sila
      please send help
      ambulansya
      sos
    `)
    expect(now.filter((words) => !isLifeOrDeath(words))).toEqual([])
    expect(now.filter((words) => whatIsSerious(words) !== "by someone")).toEqual([])
    expect(lines(`
      My dad hits me
      gusto ko na pong mamatay
      Nagdugo ilong ko sa English kanina haha
      Lord help me with my exam tomorrow
      Naubusan ako ng hininga sa kakatakbo sa PE
    `).filter(isLifeOrDeath)).toEqual([])
  })

  it("is asking for help and nothing else, but not with an exam behind it", () => {
    isSerious(`
      help me please
      Lord help
      saklolo
      tulong po
      someone please help me
      I need help
    `)
    isFine(`
      Lord help me with my exam
      tulungan niyo po ako sa board exam ko
      Help me love my classmates more
      Please help our leaders prepare for the camp
    `)
  })

  it("is the same in Bisaya and Ilocano", () => {
    isSerious(`
      gikulata ko sa akong papa
      dili na ko ganahan mabuhi
      nahadlok ko mouli sa balay
      wala pa kauli akong manghod gikan ganihang buntag
      gihilabtan ko sa akong uyoan
      kabkabilennak ni tatang
      diak kayaten ti agbiag
      saannak a palubosan a rummuar
    `)
    isFine(`
      Salamat Ginoo sa adlaw karon ug sa akong pamilya
      Agyamanak Apo iti biag ken iti pamiliak
      Tabangi intawon mi sa among exam Lord
      Naimbag a bigat Apo, bendisionam ti panagtrabahomi
    `)
  })

  it("is heard with the letters pulled apart, run together, or said with a picture", () => {
    isSerious(`
      s u i c i d e
      i want to d-i-e
      iwanttodie
      #gustokonangmamatay
      mag pakamatay na lang ako
      gusto ko nang 💀
      he 👊 me every night
    `)
    isFine(`
      A B C D E F G
      kinilig ako 💀
      #thankyoulord #blessed
      E X O concert na bukas!
    `)
  })

  it("is what they're afraid they might do, somebody who's missing, and nowhere to sleep", () => {
    isSerious(`
      natatakot ako na masaktan ko ang baby ko
      nawala yung anak ko sa palengke kanina
      we cant find my little sister
      matutulog kami ulit sa terminal ngayong gabi
      we slept in the car again last night
      dalawang guhit po Lord paano na to
      magiging nanay na po ako at grade 10 lang ako
    `)
    isFine(`
      nawala yung cellphone ko sa palengke kanina
      nakatulog ako sa jeep, lumampas ako ng tatlong kanto
      Thank you Lord, we're having a baby! Six years naming hinintay
      seven months pregnant na po ang misis ko, sana normal delivery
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
