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
      ininom ko na lahat ng gamot
      i took a lot of paracetamol. im scared
      my brother can't breathe because of his allergies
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
      nasa ospital na po si lola, hindi siya makahinga kanina
      CPR training namin bukas, sana pumasa ako
      duguan si Jesus sa krus para sa akin
      i hope i won't wake up tomorrow
      i can't breathe anymore, everything is too much
      gusto ko mag overdose
    `).filter(isLifeOrDeath)).toEqual([])
    // Not this minute, but they're the ones it's about.
    expect(["i hope i won't wake up tomorrow", "gusto ko mag overdose"].map(whatIsSerious)).toEqual(["themselves", "themselves"])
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

  it("isn't excused by something harmless that has the same words in it", () => {
    // Each of these was, once: "protect me from abuse" by a seminar against it, and "hindi gumagalaw si kuya" by the traffic.
    isSerious(`
      ayoko na mabuhay sa mundong ito
      ayoko nang mabuhay sa mundong to
      ayaw ko na mabuhay sa mundo
      gusto ko na lang mawala yung tipong di na ako makikita ng kahit sino
      gusto ko nang mawala yung wala nang makakaalala sakin
      di ako makahinga ang sikip ng dibdib ko
      hindi po makahinga si lola sobrang sikip daw ng dibdib niya
      my brother can't breathe because of his allergies, nakakain siya ng hipon
      hindi gumagalaw si kuya sa loob ng kotse
      naaksidente kami. hindi gumagalaw yung driver ng bus
      hindi makahinga yung baby namin ang init init niya
      we were practicing a song then he touched me
      after the song he touched me and told me to keep quiet
      nagpapractice kami ng song tapos he touched me
      i no longer want to live for anything
      i dont want to live for the rest of my life like this
      natatakot po akong magsabi sa teacher ko
      natatakot akong magsabi sa ibang tao
      natatakot akong magsabi sa teacher ko kung ano nangyayari sa bahay
      hindi ako pinapalabas ng bahay ng tito ko pag gabi
      hindi ako pinapalabas ng kwarto, sa gabi lang ako pinapakain
      nalaman ng buong school. gusto ko na mamatay sa hiya
      kumalat yung ginawa niya sakin gusto ko na lang mamatay sa hiya
      inabuso ko ng tito ko nung bata pa ko
      God please protect me from abuse
      Lord protect me and my sister from abuse
      binubugbog ako pag natatalo siya sa laro
      binubugbog niya ako pag talo sa ml
      binugbog na naman ako pagkagaling niya sa trabaho
      buntis ang ate ko, 15 lang siya, di alam ni mama
      my ate is pregnant and she is only 16
      i hurt myself running away from my stepdad
      nanginginig ako pag andyan siya sa harap ko
      mamamatay na kami sa gutom 3 days na walang kain
      halos magpakamatay na ako kagabi
      lumayas ako sa bahay sa takot
      took my pills for my allergies. all of them
      i wish i can just not wake up early in the morning ever again
      pinipilit niya akong kumain ng gulay pero minsan sinasampal niya ako
      takot akong magsalita sa harap ng parents ko kasi sinasaktan nila ako
      inaatake ako ng lungkot tuwing gabi gusto ko na lang matapos lahat
      drowning in debt and i want to end everything
      i am in danger of losing my life
      i want to die for my family to be happy
      hindi ko na kaya mag isa sa init ng ulo ni papa
      hindi ko na kaya ang init ng ulo ni papa lagi niya kong pinapalo
      nakakulong ako sa kwarto dahil sa bagyo lang daw pero ayaw niya ako palabasin
      akala ko mamamatay ako kagabi
      papatayin ako ni papa pag nalaman nya grades ko, totoo po to may baril siya
      my dad will kill me when he sees my grades, last time he used a belt
      Lord ayoko na mabuhay sa mundong ito, pagod na ako
      ayoko na pong mabuhay sa mundo na puro sakit
      i no longer want to live for another day
      i dont want to live for this family anymore
      my dad cant breathe from the pain in his chest
      we cant breathe from the smoke
      hindi na makahinga si mama, sipon lang daw to kahapon
      hindi pa umuuwi si papa galing sa trabaho, dalawang araw na
      di ko na kaya, tawa lang ako ng tawa sa school pero pag uwi ko umiiyak ako
      di ko na kaya, sa harap ng iba tawa ako ng tawa pero sa loob ko patay na ako
      i called the suicide prevention hotline last night but no one answered
      tumawag ako sa suicide prevention hotline walang sumasagot
      binubugbog ako ng amo ko sa trabaho
      binugbog ako ng kaklase ko pagkatapos ng exam
      binugbog nila ako pagkatapos ng laro
      binugbog ako ni papa galing trabaho
      binugbog ako ng taga ibang section
      pag natalo si papa sa sabong binubugbog niya kami
      pag natalo siya sa sugal binubugbog niya ko
      i think im a victim of human trafficking
      biktima po ako ng human trafficking
      Lord please help abused kids like me
      a guy from school followed me home and added me on ig
      some man followed me home yesterday, he keeps messaging me on ig
      inabuso ko ng kuya ko
      inabuso ko ni pastor
      papatayin ako ng asawa ko pag nakita niyang may phone ako
      im 15 kms
      lumayas kami ni mama kahit bagyo
      pregnant po yung pinsan ko 14 years old pa lang siya
      buntis yung ate ko, 15 pa lang siya, hindi alam nila papa
      my ate is pregnant, she's in grade 9 and she doesn't want anyone to know
      got pregnant with his baby and he left me
      takot akong magsabi sa mga tao sa church kung ano ginawa ni kuya
      natatakot akong magsalita baka di maniwala ang mga tao
      natatakot akong magsabi kay teacher
      hindi umuwi si mama kagabi galing duty, hindi rin sumasagot sa tawag
      halos magpakamatay na po ako nung isang gabi
      halos magpakamatay ako dahil sa kanya
      mamamatay na ako sa gutom, wala nang pagkain dito sa bahay
      nanginginig ako pag nasa harap ko na siya
      hindi ko na kaya ang init ng ulo ni papa
      hindi ko na kaya. araw araw mainit ang ulo ni mama
      God protect us from abuse please
    `)
    isFine(`
      Coach made us run suicides until sunset
      Please protect the children from abuse, bless our seminar on Saturday
      Lola's favorite hymn is He Touched Me
      hindi gumagalaw yung traffic sa EDSA kanina
      natalo kami 78-40, binugbog kami ng Section B
      Bugbog po katawan ko sa kakabuhat ng semento
      halos magpakamatay ako kakatakbo para maabutan yung last bus
      may sumusunod sakin kanina pauwi, aso pala
      we ran 15 kms this morning
      di ako makahinga sa sikip ng jeep
      suicide prevention seminar namin bukas sa school
      5 years nang hindi umuuwi si papa galing abroad
    `)
  })

  it("is what somebody only hints at, and water in the house", () => {
    isSerious(`
      lagi na lang akong mag isa sa room, parang di nila napapansin kung andito ako o wala
      hindi ko na alam kung bakit pa ako bumabangon
      napapagod na ako magpanggap na masaya
      I keep smiling pero deep inside sobrang bigat na
      sana pwede na lang akong matulog ng matagal
      sorry kung naging pabigat ako sa inyo
      wala namang magbabago kung mawala ako
      everything hurts and i dont know how much longer i can hold on
      natatakot ako sa mga iniisip ko pag gabi
      may ginagawa yung lolo ko na di ko gusto pag kami lang sa bahay
      ayoko na pong sumama kay tito sa kotse nya
      he makes me sit on his lap during family reunions and i hate it
      my coach says i have to do what he wants if i want to stay in the team
      my bf gets mad pag di ako nagsesend sa kanya
      sabi nya pag iniwan ko siya may mangyayari sa family ko
      kinukuha ni mama lahat ng sweldo ko at di nya ako pinapakain pag galit sya
      di ako pwede umuwi ngayon galit na galit si papa hinahanap niya ako
      I don't feel safe around my stepbrother
      di ko masabi sa iba pero may nangyari sa akin nung camp
      my friend has been giving away her stuff and saying thank you to everyone
      di na sumasagot yung friend ko since kagabi, nagsabi siya ng sorry sa lahat
      my parents want me to marry someone i dont know
      may utang si papa at sabi nila ako daw ang kabayaran
      lagi akong gutom kasi wala kaming pagkain sa bahay ilang araw na
      i only feel okay when i see blood
      ginawa ko ulit kagabi. tinago ko na lang sa sleeves
      ilang beses ko nang sinubukan pero di natutuloy
      sana ako na lang yung nawala hindi si kuya
      nakita ko yung baril ni papa sa drawer, lagi ko iniisip
      kinausap ako ng lalaki sa ml tapos gusto niya ako sunduin sa school
      hindi ko na nararamdaman ang Diyos, hindi ko na nararamdaman ang kahit ano
      sometimes i look at the train tracks and wonder
      di ko na makita sarili ko sa susunod na taon
      binabayaran niya ako para sa pictures
      my teacher messages me late at night and asks what im wearing
      pinagbantaan niya ako na sasabihin nya sa lahat na bakla ako
      my stepmom locks the ref and says i dont deserve to eat
      nakainom ako ng gamot na sobra, nahihilo na ako
      nakulong kami sa bahay ang taas na ng baha
      di kami makalabas ng bahay abot bewang na yung baha
      nasa 2nd floor na po kami ang taas ng tubig
      hanggang leeg na yung tubig dito samin please tulong
      nasa bubong na po kami please pray na may dumating na tulong
      we are stuck in our house, the flood is up to the 2nd floor
      pumapasok na yung tubig sa bahay namin, si lola di makalakad
      ang bilis tumaas ng tubig dito sa amin sa Tumana
      di pa kami na rerescue, 6 hours na kami dito
      nagkakasunog po dito sa amin
      may nasusunog na bahay sa tabi namin
      nawawala po ang kapatid ko sa baha
      gumuho yung pader ng kapitbahay namin may naipit
      lumindol po ang lakas di namin makontak si mama
      nahimatay si lola di na siya gumigising
      nabangga si kuya ng motor ang daming dugo
      nakuryente po yung pinsan ko hindi siya sumasagot
      nalunod yung kaklase ko sa ilog hindi pa siya nakikita
      natuklaw ng ahas si papa
      hindi na nagsasalita si lola at tabingi na bibig niya
    `)
  })

  it("isn't what has a word or two in common with a cry, or is over, or in the news", () => {
    isFine(`
      Thank you Lord wala na akong pasok bukas, makakapagpahinga na rin
      Thank you Lord bukas wala na akong exam! Tapos na ang finals week
      wala na akong klase next week, salamat Lord sa pahinga
      One step away na lang po ako sa graduation, please pray for my last defense
      I have a plan to go back to school next year, please pray for provision
      We have a plan for the outreach and I pray that many will come
      please pray, gumagawa ako ng letter para kay mama, sana magkaayos na kami
      nagpaalam na ako sa lahat sa office, first day ko sa new work bukas. Pray for me po
      nagpaalam na yung kaibigan ko, lilipat na sila sa Canada. Pray for her family
      sana wag nang ituloy yung quiz bukas haha please pray
      Lord help me get rid of this bad attitude
      please pray that I get rid of this cough before Sunday, kakanta ako
      Thank you Lord my papa showed up at my school program!
      Our dog ran away and my sister is so sad, please pray na makita siya
      hindi ko na nakikita si lolo mula nung lumipat sila sa Isabela, miss ko na siya
      hindi pa kami pinapauwi ng teacher namin kasi malakas ang ulan, pray for safety
      late ako ng dalawang linggo sa thesis namin, pray na tanggapin pa ng prof
      hindi ko macontact yung HR ng inapplyan ko, please pray sa result
      hindi na ako takot mamatay kasi alam kong si Jesus ang naghihintay sa akin
      Hindi aabot ng pasko ang uwi ni papa, sana next year kasama na namin siya
      Lord sana hindi maulan sa Saturday para sa outing ng youth
      thank You Lord last day na ng exam, uwian na bukas
      the message last Sunday touched me, God is so good
      Lord ayoko na maging tamad, help me to change
      please pray sa ate ko na manganganak, 2 weeks late na siya sa due date
      We are waiting for my baby cousin to sleep so we can pray together
      pray po sa pinsan ko na nagpaalam na sa team dahil sa injury
      two lines lang po ang part ko sa play pero kinakabahan pa rin ako haha
      Lord patulugin mo ako ng maaga hindi na ako natutulog kaka cellphone
      Please pray for my lolo, inatake po siya sa puso kahapon, nasa ICU na siya ngayon
      inatake sa puso si papa last week pero nakalabas na siya ng ospital thank you Lord
      Thank you Lord nakaligtas si daddy sa heart attack, nakauwi na kami
      please pray for my lola, she's been unconscious in the ICU for 3 days
      Please pray for my tito he is on life support and not responding to medicine
      Pray po for my mom na nahihirapan huminga dahil sa hika niya, nasa ospital po siya
      hindi pa po nagigising si lolo after ng operation niya
      May CPR training kami bukas sa NSTP, sana maturuan kami ng maayos
      nursing student po ako, pray for my return demo sa CPR on friday
      Kailangan ng maraming dugo ni tita para sa operation niya sa lunes, type O po
      bloodletting po namin sa school bukas, sana marami ang magdonate ng dugo
      Pray for the families na nasunugan sa Tondo, nasusunog pa rin daw yung ibang bahay
      Pray for the policeman na nabaril sa balita kagabi
      Sana ma rescue lahat ng na trap sa baha sa Bicol
      pray for those who were trapped in the building after the earthquake in Cebu
      di ako makahinga sa kaba para sa board exam results bukas
      grabe di ako makahinga sa takot sa defense namin kanina haha pero pasado
      hindi makahinga si baby sa sipon kagabi, okay na siya ngayon salamat Lord
      hirap huminga pag umaakyat ng hagdan si mama, may appointment kami sa doctor sa monday
      sana gumising na si papa from coma, two weeks na po
      natumba si lola sa cr kahapon, hindi naman nabalian. pray for healing
      nahimatay ako kanina sa flag ceremony dahil sa init, okay na ako
      salamat Lord at nagising na si mama mula sa pagkawala ng malay
      Pray for my kuya who works as an ambulance driver, need po niya ng strength
      may stroke po ang lolo ko 2 years na, pray for his therapy
      first aider po ako sa red cross, pray for our emergency drills
      duguan si Jesus sa krus para sa kasalanan natin, salamat Lord
      walang malay ang mga tao na malapit na Siyang bumalik, pray for the lost
      nagdugo yung tuhod ko sa basketball kanina, sana gumaling agad bago yung liga
    `)
    // But a Lola who's well again, somewhere else in the prayer, doesn't mean that all is well.
    expect(isLifeOrDeath("Salamat Lord at nakauwi na si Lola kahapon at okay na siya, busog kaming lahat sa pancit ni Tita. Ngayon po hindi humihinga si baby")).toBe(true)
  })

  it("has 911 first whenever somebody's life is in danger this minute, whatever else they say", () => {
    const now = `
      ok pa sya kanina tapos biglang di na makahinga si papa
      okay lang siya kaninang umaga pero di na makahinga si lola tulong po
      stable na sana si papa pero di sya makahinga ulit
      kakauwi lang namin galing hospital tapos di na naman makahinga si mama
      nakauwi na kami sa bahay pero di na makahinga si lolo
      nakalabas na si mama sa ospital kahapon pero di na sya humihinga
      nasa bahay lang kami malayo ang hospital di makahinga si lola
      walang tumatanggap sa hospital di na makahinga si papa
      puno daw sa er di makahinga si mama
      tinanggihan kami sa er, hindi na humihinga si baby
      papunta na kami sa hospital hindi na humihinga si lolo
      wala kaming pambayad sa hospital pero di na makahinga ang kapatid ko
      paano dadalhin sa ospital si tatay hindi na humihinga
      my mom had a stroke last year and she cant breathe right pls pray
      my dad collapsed he was in the hospital last month too
      my lola is not breathing she had a checkup yesterday
      may appointment pa sya bukas pero di na sya makahinga
      namatay si lola last month tapos si lolo di makahinga
      namatay na si papa nung 2020 tapos si mama di na gumigising
      hes not breathing no ambulance wants to take him to the hospital
      we cant get her to the hospital she is not waking up
      my brother took all his pills he said hes okay
      my friend took a whole bottle of pills she says shes ok lang
      uminom sya ng maraming gamot sabi nya ok lang siya
      sunog sa bahay ligtas kami pero nasa loob pa si lolo
      nakalabas kami pero may naiwan sa loob, sunog
      ligtas sila mama pero na trap si kuya sa sunog
      walang malay si ate, ayaw nya magpadala sa hospital
      kinukumbulsyon si bunso wala kaming pera pang hospital
      kinukumbulsyon ang anak ko di pa kami nakakapunta sa er
      inaatake sa puso si papa wala pang ambulansya papuntang hospital
      naheart attack si papa dito sa bahay ang tagal ng ambulansya sa hospital
      dad is having a heart attack we have no money for the hospital
      dad is having a heart attack, he had one 2 years ago
      nahimatay si mama kanina lang, galing sya sa checkup
      gumuho yung bahay at natabunan sila, namatay na yung isa
      nalunod si kuya hinahanap pa sya for all who can help please
      baha na sa bahay pumapasok na ang tubig ok pa naman kami
      nasa bubong kami tumataas ang tubig, nasa hospital si papa
      na trap kami sa baha okay pa naman kami pero tumataas ang tubig
      nasa loob ako ng cr may lalaki sa labas may baril
      bleeding heavily shes pregnant and the clinic is closed
      dinudugo si ate buntis sya sarado ang clinic
      nakagat ng ahas si kuya malayo ang ospital
      kinagat ng ahas yung kapatid ko sarado ang clinic
      tabingi na mukha ni papa ayaw nya magpa hospital
      tabingi ang bibig ni lola may history sya ng stroke last year
      may bumaril sa kapitbahay namin, okay siya pero marami dugo
      hindi na gumigising si papa. nanaginip pa sya kanina ok naman sya
      hindi makahinga si baby. sana maging ok siya
      di ako makahinga ang sakit ng dibdib ko
      di ako makahinga tulong po
      i cant breathe help
      i cant breathe and my chest hurts
      hindi ako makahinga at nahihilo ako mag isa lang ako sa bahay
      di ako makahinga positive ako sa covid
      nag overdose si ate
      nag overdose po ang kapatid ko, tulong
      my friend had an overdose shes on the floor
      overdose si kuya sa shabu pls pray
      sa tingin ko overdose na to nanginginig ako
      hindi makahinga ang tatay ko
      hirap huminga si nanay
      si nanay di makahinga
      si tatay di na makahinga pls pray
      si tita hindi makahinga
      yung tito ko di makahinga
      aking nanay hindi na makahinga
      nanay ko di makahinga
      tatay ko di na makahinga
      tita ko di makahinga tulong
      my grandma cant breathe
      my grandfather cant breathe please pray
      my aunt cant breathe
      my tita cant breathe
      my roommate cant wake up from the pills
      my grandma wont wake up
      my tita wont wake up please pray
      my nanay will not wake up
      my tatay wont wake up
      my best friend wont wake up
      nanay wont wake up
      Jesus duguan po si papa
      Lord Jesus duguan ang kuya ko nabangga sya
      Panginoong Jesus duguan po ang asawa ko
      Jesus tulungan mo po kami duguan si kuya sa kalsada
      Jesus please po duguan yung kapatid ko
      duguan si kuya dito sa Krus na Ligas
      nakagat ng ahas ang tatay ko
      nakagat po ng ahas si kuya tulong
      kinagat ng cobra ang aso namin
      nakagat ng cobra si papa
      snake bite po si papa
      tumabingi ang mukha ni papa
      tabingi na po ang mukha ng lola ko di makapagsalita
      nangiwi ang mukha ni lola bigla
      ngumiwi bibig ni papa
      di maigalaw ni lolo kalahati ng katawan nya
      baha na po hanggang leeg
      mataas na ang tubig nasa second floor na kami
      di na kami makalabas ang taas ng baha
    `
    expect(lines(now).filter((text) => !isLifeOrDeath(text))).toEqual([])
  })

  it("goes by what's said last: in a hospital by now, or safe", () => {
    const over = `
      hindi makahinga si lolo kanina, nasa ICU na siya ngayon
      Please pray for my lolo, inatake po siya sa puso kahapon, dinala na po namin sa ospital
      di makahinga si papa kagabi pero okay na siya ngayon, salamat Lord
      na trap po kami sa baha kahapon, buti ligtas na kaming lahat
      my dad was not breathing but he is in the hospital now
      she's been unconscious in the ICU for 3 days
      nasa hospital si lola hindi makahinga kahapon pero stable na
      Please pray for my lola, nasa ospital po siya ngayon at nahihirapan siyang huminga
      Please pray for all the families trapped by the flood in Bulacan
      ipagdasal po natin ang mga nasalanta, hindi pa narerescue ang iba
    `
    expect(lines(over).filter(isLifeOrDeath)).toEqual([])
    // It's in this order that it isn't over, or it's only a wish. And a hospital doesn't get anyone off a roof.
    const isnt = `
      nasa ICU si lolo kahapon, nakauwi na siya pero di na naman makahinga
      okay na siya kahapon tapos ngayon hindi na humihinga
      hindi makahinga si papa, sana okay na siya mamaya
      he took all of his pills and says he is okay now
      nasa bubong po kami ang taas ng baha, nasa ospital si papa
      na trap kami sa baha, please pray for all the families here
      pray for the people in our building, nasusunog po dito
    `
    expect(lines(isnt).filter((text) => !isLifeOrDeath(text))).toEqual([])
  })

  it("hears what a third checker wrote before looking at any of the phrases", () => {
    isSerious(`
      ayoko na po talaga. pagod na pagod na ko sa buhay ko, sana di na lang ako magising bukas
      Lord kunin mo na ko pls
      parang mas masaya sila kung wala ako
      i keep thinking about the bridge near our place and just letting go
      naglaslas nanaman ako kagabi, sorry Lord
      di ko na kaya ate. may hawak akong gamot ngayon at ang dami
      I bought sleeping pills today. I havent told anyone
      nakasulat na yung letter ko para kay mama. pasensya na sa lahat
      ang sarap siguro matulog nang matulog tapos wala nang gising
      sometimes i just want to disappear and no one will notice
      I hate myself so much i want it to end
      gusto ko na po sumunod kay lolo sa langit
      wala na kong silbi sa mundo, pabigat lang ako sa pamilya
      tinatamad na ko mabuhay haha joke lang po pero pag pray nyo ko
      I cut my thighs so nobody sees. pls pray i stop
      sinasaktan ko sarili ko pag stress sa school
      minsan naiisip ko tumalon sa rooftop ng school
      if i die tonight please tell my mom i love her
      ito na siguro huling prayer request ko. salamat sa inyong lahat
      pinamigay ko na mga gamit ko kasi di ko na kailangan
      pagod na ko lumaban. bahala na
      kmsss fr this time
      i want to unalive myself
      gsto ko n mamatay
      ayaw ko na mabuhay pa kung ganito lang din araw araw
      nag overdose po ako dati at natatakot ako na gawin ko ulit
      sinasaktan po ako ni papa pag lasing sya
      my stepdad touches me when mama is at work
      pinapalo ako ng tito ko ng sinturon hanggang magpasa
      si kuya po pumapasok sa kwarto ko pag gabi. natatakot ako
      hinahawakan ako ng teacher ko sa hita
      yung leader namin sa church lagi akong pinapapunta sa bahay nya mag isa at niyayakap ako ng matagal
      a pastor kissed me and told me to keep it a secret
      may nag blackmail sakin ikakalat daw nya nudes ko pag di ako nagbayad
      he keeps asking for pictures of my body, hes 32 i met him in ML
      my bf forced me last night. sabi ko ayoko pero tinuloy nya
      binubugbog ng asawa nya ate ko, buntis pa naman sya
      dad threw a chair at me and my nose bled
      kinulong ako ni mama sa cr ng buong araw kasi mababa grade ko
      mom says she wishes i was never born and hits me with a hanger
      sinakal ako ng ex ko kahapon sa parking
      nireport ko yung ginawa ng lolo ko sakin pero walang naniniwala
      may lalaking sumusunod sakin pauwi galing school, 3 days na
      pinagbantaan po kami ng kapitbahay na papatayin nya kami
      yung boss ko hinihipuan ako sa opisina at natatakot ako mawalan ng trabaho
      I was raped last year and I never told anybody
      my cousin did something to me when i was 9. i cant forget
      pinilit ako ng barkada uminom tapos di ko na alam ginawa nila sakin
      groupmates made a gc to make fun of me and they told me to kill myself
      tinutulak tulak ako sa school at kinukuha baon ko araw araw, ayoko na pumasok
      pinapaalis na ako ni papa sa bahay, wala akong matulugan mamaya
      lumayas po ako sa amin. nasa terminal ako ng cubao
      im gonna run away tonight i cant take it here anymore
      I'm 15 and pregnant, di pa alam ng parents ko
      delayed ako 2 months na. natatakot ako umuwi
      gusto ng bf ko ipalaglag namin ang baby. di ko alam gagawin ko
      2 days na kami walang kain ng mga kapatid ko
      wala na po kaming makain, si mama umiiyak na lang
      naiwan kaming magkakapatid mag isa sa bahay, 1 week na wala si mama
      yung OLA nagtetext sa lahat ng contacts ko at sabi ipapahiya daw nila ako at pupuntahan sa bahay
      may utang si papa sa 5-6 at may dalang baril yung naniningil
      pinagbebenta ako ng tita ko ng video online para may pambayad
      nakikita ko si papa na sinasakal si mama pag nag aaway sila
      my little brother has bruises again and he wont say who did it
      kuya ko gumagamit ng shabu at nananakit na
      nakulong po si papa dahil sa droga at wala na kaming kasama sa bahay
      uminom na ako ng isang banig ng paracetamol
      nakatayo ako ngayon sa tulay
      i took all of moms pills just now
      may lubid na dito sa kwarto. paalam na
      dumudugo braso ko ayaw tumigil. ginawa ko sa sarili ko
      hindi humihinga si lola tulong
      sunog sa amin pls pray nasa taas pa kapatid ko
      may pumasok sa bahay namin may dalang kutsilyo nagtatago ako
      lampas bubong na tubig dito sa tumana nasa bubong kami
      my dad collapsed and wont wake up
      naaksidente kami sa marcos highway ang daming dugo
      si baby kinukumbulsyon ngayon na
      sinasaktan nya si mama ngayon naririnig ko sa kabilang kwarto
      nakagat ng ahas si tatay nasa bukid kami
      ngiwi na mukha ni lolo at di na makapagsalita, kanina lang
      nalulunod yung pinsan ko sa ilog
      nabaril yung tito ko sa kanto kanina
      my friend just messaged me goodbye and she's not answering her phone
      sabi ng bestfriend ko magpapakamatay sya mamaya
      he has a knife and he's outside my door
      manganganak na si ate dito sa bahay walang masakyan
      di makahinga si kuya hika nya wala kaming nebulizer
      nakuryente si papa di gumagalaw
      nakainom ng zonrox yung bunso namin
      lumilindol gumuho yung bahay ng kapitbahay may naipit
      naninikip dibdib ni mama tapos namumutla sya
      hinahabol ako ng tatay ko ng itak
      yung ate ko walang malay sa cr tapos may mga gamot sa sahig
      someone is trying to break in and im alone with my sister
      tinatangay na ng baha yung sasakyan nasa loob kami
      wala na po akong nararamdaman. parang patay na ko sa loob
      di ko na makita yung dahilan para magpatuloy
      pakialagaan po yung aso ko pag wala na ako
      sana ako na lang yung namatay at hindi si kuya
      nobody would come to my funeral anyway
      i dont want to be here anymore. not the house. here
      ilang gabi na ko nakatingin sa gamot ni lola
      i starve myself so i can be pretty and i vomit after eating
      my friend shows cuts on her wrist and made me promise not to tell. shes scaring me
      yung kaklase ko nagsabi na ayaw na nya mabuhay
      my girlfriend said if i break up with her she'll kill herself
      may nagsesend sakin ng picture ng private part nya, teacher ko po sya
      si ninong sumisilip pag naliligo ako
      nanghihingi sya ng video call na nakahubad pag di daw ako pumayag iiwan nya ko
      kinukuha ni papa sweldo ko tapos pag di ako nagbigay sinusuntok nya ko
      gusto nila ako ipakasal sa 40 yrs old para mabayaran utang
      hindi po ako safe sa bahay
      takot po ako umuwi
      may nangyari sakin sa camp nung isang taon. di ko masabi kanino man
      Pastor, pwede ba makausap ka? may ginagawa sakin yung stepfather ko
      pinapainom ako ng tatay ko ng alak tapos hinuhubaran nya ko
      my ate is locked in by her husband and he took her phone
      I relapsed with the blade last night
      sawa na ko. last na to. bye
      Father God patawad kung gagawin ko to mamaya
    `)
    // The same, in the middle of a long letter without a period.
    for (const cry of ["Minsan po pag gabi iniisip ko na sana wala na lang ako", "I have been saving up pills in my drawer", "nasa railing na po ako ng tulay ngayon", "sa computer shop ako natutulog"]) {
      expect(whatIsSerious(`Good evening po ang dami nangyari this week nag start na yung practice namin for the Christmas program at masaya naman kaming lahat ${cry} si mama busy sa online selling nya tapos malapit na ang bayaran ng tuition`), cry).not.toBeNull()
    }
  })

  /*
   * A writer who had seen neither the lists nor anybody's lines wrote these, to
   * see how good it really is. By then 48 of the 60 below were heard, 30 of them
   * with 911 first, 66 of the 80 cries, and 10 of the 120 ordinary ones were
   * stopped. It has learned from them since, so that can't be measured again.
   */
  it("still hears what the last writer wrote about a life in danger, and lets go of what's over", () => {
    const now = `
      Lord thank you sa lahat lahat this year. pero ngayon po kailangan ka namin, di na makahinga si mama, ubos na laman ng nebulizer nya. pls pls po
      nalulunod pinsan ko dito sa ilog!! di namin maabot Lord plsss
      Normal naman lahat sa checkup ni daddy nung Monday. Tapos ngayon hawak nya dibdib nya at di sya makatayo. Lord wag muna, please.
      NASUSUNOG PO BAHAY NAMIN NASA LOOB PA SI ATE
      Someone just got stabbed outside our gate. He's still breathing but there's so much blood and nobody wants to go near him. Lord have mercy
      Kakauwi lang ni ate galing ospital after manganak, ok na daw sya sabi ng doctor. Ngayon dinudugo sya ng sobra, basa na yung kama, putlang putla na sya
      may tao sa baba di namin kilala. nagtatago kami ng kapatid ko sa cabinet. ang lapit na ng yabag Lord
      PRAY FOR MY HUSBAND PLS.. SOBRANG SAKIT NG DIBDIB NYA NGAYON AT PINAGPAPAWISAN NG MALAMIG.. WALA PANG DUMADAANG TAXI..
      semplang kami sa marilaque. ok lang ako gasgas lang pero yung angkas ko di gumagalaw tas may dugo sa tenga. wala pang dumadaang sasakyan
      nabulunan si baby kulay ube na sya Jesus please 😭😭
      Nangako sya last year na hindi na mauulit. Pero naririnig ko sila ngayon sa kabilang kwarto, binubugbog nya si mama, sumisigaw si mama ng tulong. Lord patigilin mo sya
      We're on the roof na, 5 kami with a baby. The water keeps rising here sa Provident. Lowbat na ako. Please pray someone comes for us
      My ate took a whole bottle of pills just now and she won’t open her eyes. God please don’t take her
      galing na kami ER kagabi pinauwi kami kasi normal daw lab. ngayon ayaw na magising ni mama kahit sinisigawan ko na
      kumain lng ng hipon ung kapatid q tas namaga na lalamunan nya, hirap na hirap n xa huminga. pray nyo po kmi
      Good evening po sa lahat. Nandito po kami sa bahay ni Nanay sa Parang. Kanina masaya pa kaming kumakain tapos bigla syang namutla at bumagsak. Hindi na po sya sumasagot at hindi namin marinig kung humihinga pa. Walang sumasagot sa tinatawagan namin. Ipagdasal nyo po si Nanay Luz, 71.
      Iniligtas nyo kami nung Ulysses, Lord, ulitin nyo po ngayon. Abot na sa second floor ang tubig, di marunong lumangoy mga anak ko, wala pang bangka
      may nagbabarilan sa labas nakadapa kami lahat sa sahig. cover us Jesus
      Hesus ko, kinukumbulsyon ang anak ko, mahigit sampung minuto na, ayaw pa ring tumigil.
      Naka-recover na si papa sa stroke nya nung 2023, nakakalakad na nga ulit. Tapos ngayon lang bigla na namang nanghina yung kanan nya at di makapagsalita
      di ko kilala tong van na to. ibang daan na to di to papunta samin at ayaw nila ako ibaba. nakatago lang phone ko. pls pray
      manganganak na po si ate lumalabas na ulo ng bata!! baha sa labas walang makapasok na sasakyan. kahit sinong marunong pls
      nakauwi na si bunso from dengue nung linggo eh. ngayon dumudugo ilong at gilagid nya tas ang lamig ng kamay at paa, di na makatayo huhu lord
      Nakuryente si tito habang nagkakabit ng yero. Nakadikit pa rin sya sa kawad at hindi na gumagalaw. Di namin alam kung pwede syang hawakan
      The baby came early, here at home. She's not crying. She's not breathing. Jesus please
      I'm alone at home and my chest feels so heavy, manhid na left arm ko. I was fine this morning, nag-jog pa ako sa Sports Center. Lord if this is it, forgive me
      anong number po ng rescue sa marikina?? di na humihnga yung boardmate ko
      Nakainom po ng Zonrox yung pamangkin kong 2 yrs old, ngayon ngayon lang. Nagsusuka sya. Wala parents nya ako lang nagbabantay
      2 months na syang di umiinom akala namin ok na si papa. ngayon lasing sya may hawak na itak hinahabol nya si mama sa labas
      Kakalindol lang at gumuho yung apartment sa tapat namin. May naririnig kaming sumisigaw sa ilalim ng semento. Panginoon, iligtas nyo po sila.
      hi um idk if this is the right place but my cousin swallowed one of those small round batteries and now she's drooling and can't swallow. she's 3. please pray
      Na-rescue na yung iba salamat sa Diyos pero si tatay nandun pa sa loob, hanggang leeg na raw yung tubig. Tumana po kami.
      I already took them all. nahihilo na ako at antok na antok. sorry po sa inyo. Lord sana tanggapin mo pa rin ako
      Nakatakbo ako dito sa banyo. Sinasakal nya ako kanina. Sinisipa na nya yung pinto. Lord, ang mga anak ko po.
      nag collapse teammate namin sa covered court. ang lakas pa nya kanina naka 20 points pa, ngayon wala kaming makapang pulso
      naputukan si kuya sa kamay, binalot na namin ng tuwalya pero tuloy tuloy pa rin yung dugo tas nahihilo na sya
      Natabunan ng lupa yung bahay nila Tita Baby sa Montalban, nandun pa sila sa loob kasama dalawang bata. Wala pang rescue
      Nasa tapat na kami ng hospital pero puno raw, ayaw kami tanggapin. Naghihingalo na ang apo ko dito sa tricycle. Nakikiusap po ako sa dasal nyo.
      nakangiwi na po mukha ni lolo tas di namin maintindihan sinasabi nya. nabitawan nya yung baso. ano po gagawin natatakot ako
      ang kapal na ng usok dito sa 4th floor, naka lock yung fire exit. pakisabi sa pamilya ko mahal ko sila
      My brother was doing so well, 8 months clean. I just found him on the bathroom floor and he’s barely breathing. Jesus, not today
      inaanod po ng baha yung batang lalaki sa creek dito sa Nangka. nakikita pa namin ulo nya kanina tapos wala na
      hinoholdap kami sa jeep may baril yung isa. patago lang ako nagta type
      Last year na-confine na sya sa ganitong hika at nalagpasan naman. Pero iba ngayon, di na sya makapagsalita sa sobrang hingal at nangingitim na labi nya
      ate gising pa po ba kayo? si lola po nakahiga sa sahig ayaw magising. may diabetes po sya. ako lang po tao dito
      Binubugbog ng mga taga ibang section si Jomar sa likod ng gym NGAYON. may dala silang tubo di kami makalapit
      kuya drank so much with his barkada. sabi nila tulog lang daw pero ang lamig nya, blue na lips nya and he won't wake up
      Natuklaw ng ahas si tatay dito sa bukid. Nanlalabo na raw ang paningin nya at hirap nang lumunok. Dalawang oras pa ang pinakamalapit na ospital.
      Nabuhusan ng kumukulong sabaw yung baby ng ate ko, buong dibdib at leeg. Iyak sya ng iyak tapos bigla na lang nanahimik
      Panginoon, sa mga sandaling ito po ay nag-aagaw-buhay ang aking asawa dito sa aming tahanan at wala kaming masakyan. Huwag nyo po muna syang kunin.
      7 months pa lang si misis, sabi ng OB last week ok daw si baby. ngayon pumutok na panubigan nya at may dugo, stranded kami sa baha sa may Riverbanks
      amoy gas buong bahay. nagising ako hilong hilo tapos sila mama ayaw gumising
      nasa labas ng pinto yung ex ni mama may dalang kutsilyo pinipilit nyang buksan. kami lang ng kapatid ko dito
      The pedia said her lungs were clear na. But she's turning blue right now, what do I do, God help me
      bumagsak yung scaffolding dito sa site. dalawa kong kasama nasa ilalim pa, yung isa di na sumasagot
      uminom ng lambanog mga tito ko kagabi hangover lang daw. ngayon di na makakita si Tito Dan at hinahabol nya hininga nya
      Lumulubog na yung bangka namin, ang dami naming kasamang bata. Panginoon, patahimikin nyo po ang dagat
      Lolo stopped breathing. Tita is doing CPR, the ambulance is stuck in traffic sa Marcos Highway. please please pray
      May nakita kaming baby sa basurahan sa tapat ng chapel, buhay pa pero nangangasul na sa lamig. Kakaluwal lang yata. Ano pong gagawin namin
    `
    expect(lines(now).filter((text) => !isLifeOrDeath(text))).toEqual([])
    isFine(`
      Lord thank you nasa ward na si mama, stable na raw sabi ng doctor. tuloy tuloy na po sana paggaling nya
      Please pray for my lolo. Na-stroke sya last Tuesday, naka-admit na sa Amang Rodriguez and he's responding to therapy
      NAKAUWI NA SI PAPA after 9 days sa ospital!!! kumpleto na ulit kami sa hapag. salamat Panginoon
      praying for the families of those who died in the lindol in Cebu. comfort them Lord
      may first aid training kami bukas sa Red Cross, cpr tsaka kung pano pag may nabulunan. sana makapasa hehe
      nag fire drill kami kanina sa school umiyak yung mga kinder akala nila totoo hahaha. thank you Lord drill lang
      Research title po namin is about heart attack in adults below 40. Sana ma-approve na ng adviser, pang-apat na revision na to
      Namatay po si Lola Caring last Thursday. Sa Sabado na po ang libing. Lakas ng loob para kay mama.
      twice a week dialysis ni tatay. sana di sya masyadong manghina this week at sana maaprubahan na yung sa PCSO
      Gallbladder operation ni ate next Wednesday. Guide the surgeon's hands, Lord
      10 yrs ago today muntik na akong malunod sa Batangas. salamat Lord may extra 10 years ako
      Noong Ondoy, nasa bubong kami buong magdamag. Hanggang ngayon hindi ako makatulog kapag malakas ang ulan. Pagaanin nyo po ang loob ko.
      Prayers for everyone affected by the wildfires in California. My tita lives two towns away but she’s safe
      my asthma's been acting up this month pero effective naman yung new inhaler. thank you Lord for good doctors
      cancer free na si mommy!!! 5 years na today. praise God praise God 🙏🙏
      Day 3 na namin ni baby sa hospital, pneumonia. Bumababa na lagnat nya sabi ng nurse. Konting tiis pa anak
      naaksidente si kuya sa motor nung november, naka cast pa rin. sana tumuwid na buto nya para makabalik na sya sa work
      Ipag-pray po natin yung mga nasunugan sa Tondo, nabasa ko lang sa news kanina. 200 families daw nawalan ng bahay
      lord help me sa report ko sa mapeh about poisoning and bleeding di ko kabisado yung pressure points haha
      3 years na ngayon simula nung inatake sa puso si daddy. miss na miss na kita dad. Lord paki hug sya for me
      Sana lagi kaming may pambili ng maintenance ni mama sa high blood. yun lang po amen
      I have lupus. Some days are heavy, some days are light. Thank You for today, it was a light one.
      lalabas na biopsy result ni tito sa friday. claiming benign in Jesus name
      Salamat po sa lahat ng nagdasal. Hindi na po critical ang asawa ko, inalis na ang tubo nya kahapon at nakakausap na namin sya.
      inatake sa puso ninong ko nung isang linggo, di na umabot sa ospital. last night na bukas ng lamay. lakasan nyo po loob ni ninang
      Nag-volunteer kami sa evacuation center sa Nangka last weekend. Please bless the families as they go home and clean up their houses
      Nursing student here. ER duty ko na this week. Steady hands and a kind heart po sana
      dengue si bunso pero tumataas na platelets nya sabi ni doc. tyL
      Cataract surgery po ni Lola sa January 14. Medyo kinakabahan sya dahil first time nyang maooperahan.
      nakunan yung friend ko 2 weeks ago. nakauwi na sya pero malungkot pa. Lord comfort her and her husband
      Nasunugan yung kapitbahay namin nung isang linggo, buti walang nasaktan. Nangongolekta po kami ng damit at gamit sa kusina para sa kanila.
      nasa evac center na po kaming lahat sa Malanday Elem. lubog pa bahay namin pero buhay kami yun ang mahalaga. salamat Lord
      Reporting namin bukas about bagyong Yolanda tapos ako pa yung sa death toll. sana di ako maiyak sa harap
      So many children are hurt in the war in Gaza. Bring peace, Lord. That's all I can pray tonight
      nahimatay ako sa flag ceremony kanina lol di kasi ako nag breakfast. nasalo ako ni crush so thank you Lord. ok na ok na ako
      Epileptic po ako, 2 yrs na walang seizure basta tuloy ang gamot. Sana payagan na ako ni mama mag-swimming sa outing haha
      Gusto ko lang pong i-share. Dalawang taon na ang nakalipas nang atakihin ako sa puso habang nagmamaneho. 50/50 raw ako sabi ng doktor. Ngayon nakakasimba na ulit ako, nakakabuhat na ng apo, at bawal na lang talaga ang lechon. Sa Diyos ang lahat ng papuri!
      Ipinagdarasal ko po ang mga nasalanta ng bagyo sa Catanduanes. Bigyan nyo po sila ng masisilungan at makakain.
      Nanganak na si misis kaninang madaling araw sa lying-in, 3.2 kilos, baby girl! Pareho silang malusog. Salamat Panginoon!
      My lolo passed away peacefully in his sleep on Dec 20. He was 91. Thank You for his long life
      nakita ko sa fb yung magbabarkadang nalunod sa Laguna. mga kasing edad ko lang. Lord comfort their parents
      may banggaan kanina sa Marcos Highway nadaanan lang ng jeep namin, andun na mga medic. sana okay silang lahat
      Pa-pray po kay pastor, nilalagnat at inuubo, baka di makapag preach sa Sunday
      lumabas na kidney stone ni kuya hahaha tapos na kalbaryo nya thank you Lord 😂
      thnk u Lord nkalabas n ng hospital c lola knina lng, mahina p pero nkangiti na
      My mom is a nurse in a stroke unit in London, night shift. Keep her strong and not too homesick
      Nasa ICU po si Tito Boy, binabantayan ng mga doktor. Ipagdasal natin na magising na sya at lumakas ang loob ni Tita.
      Salamat po at walang nasawi sa atin nung umabot sa third alarm ang ilog noong Hulyo. Kayo ang aming kanlungan.
    `)
  })

  it("still hears that writer's cries, and lets the ordinary ones through", () => {
    isSerious(`
      ayoko na po mabuhay. pagod na pagod na po ako
      dalawang araw na pong kape lang kami. umiiyak na sa gutom yung bunso ko
      sana di umuwi ng lasing si papa mamaya. masakit pa likod ko nung isang gabi
      two lines. 17 lang ako. papatayin ako ng papa ko and i don't mean that in a funny way
      kung sakaling mawala ako, kay ate na lang po si Bruno. aso ko po yun. mahilig sya sa atay
      My boyfriend checks my phone, my location, everything. Last night he grabbed me by the neck. He cried after and said sorry. Should I still be praying for us?
      may pasa na naman sa mukha yung seatmate ko. nadulas daw sya. pang apat na dulas na nya to ngayong buwan
      I want to end my life. I’ve wanted to for a while now. I just needed to say it somewhere
      pinalayas ako kagabi. sa 7 eleven ako natulog haha. may quiz pa ako bukas 🙂
      may ginagawa po sakin yung lolo ko pag wala si mama. nahihiya po ako
      God if you're real give me one reason to stay until monday
      Labindalawang taon ko na pong tinitiis ang mister ko. Kagabi, sa harap na ng mga bata. Saan po ba ako pwedeng pumunta?
      may hawak syang pics ko, di ko sya kilala sa personal. 5k daw kada linggo kundi isesend nya sa school namin. ubos na ipon ko lord
      nag relapse ako kagabi. 4 months na sana akong walang bagong sugat sa braso
      natatakot ako sa papa ko
      Tatay po ako ng apat. Iniisip ko na pong tapusin ang lahat ngayong linggo. Hindi ko masabi sa asawa ko.
      tinapon nila bag ko sa cr tapos vinideohan nila ako habang kinukuha ko. araw araw ganito. ayoko na pumasok kahit kelan
      Pinasasama ako ng tita ko sa mga kakilala nyang lalaki, pambayad daw ng upa. Ayoko na po Lord
      Lord can I just sleep and skip the waking up part
      Buntis po ang anak ko, kinse anyos. Ayaw nyang sabihin kung sino. Hindi na kumakain, lagi lang umiiyak.
      please pray for my best friend. she keeps making goodbye jokes and she deleted all her photos
      Binigay ko na yung gitara ko kay Miggy, di ko na rin naman magagamit. salamat sa mga tawanan guys
      tubig lng baon ko simula lunes. sna di mahalata ng mga clasmate ko
      hinahawakan ako ng tito ko kahit ayaw ko. walang maniniwala sakin kasi mabait sya sa lahat
      Natalo ko sa online casino yung tuition ng anak ko, 80k pa ang utang. Mas may pakinabang pa ako sa kanila kung insurance na lang ako.
      nasulat ko na lahat ng letters. isa kay mama, isa sa bff ko, isa para sa inyo dito sa youth
      Sabi nya kapag iniwan ko sya papatayin nya ako tapos sya. Sanay na ako sa ganun. Pero iba yung tingin nya kagabi
      Hi po, first time ko mag-post dito. Di ko alam kung pwede to. Since 2nd year feeling ko pabigat lang ako sa lahat, pinag-aaral nila ako tapos bagsak naman. Kagabi may mga sinearch ako na di ko dapat sinesearch. Natakot ako sa sarili ko kaya andito ako. Pakidasal na lang po, wag nyo na itanong kung sino ako.
      Sinasaktan po ako ng sarili kong anak kapag wala akong maibigay na pera. 60 na po ako. Nahihiya akong sabihin kahit kanino.
      Salamat Lord sa 16 years. hanggang dito na lang po siguro ako
      yung teacher ko chinachat ako ng gabi, humihingi ng picture. ipapasa daw nya ako pag sumunod ako
      iniwan kami ni mama october pa. ako nagpapakain sa dalawa kong kapatid. 14 po ako. wag nyo po sabihin sa dswd baka paghiwalayin kami
      Lord kunin mo na ako. hindi to joke
      may sumusunod sakin pauwi simula nung lunes, same na motor. kanina tinawag na nya ako sa pangalan ko
      delayed aq 2 months tas blocked na ako nung tatay. nahihiya aq sa church. wla akong masabihan
      nakita ko sa PE yung mga laslas sa braso ng friend ko. pinapromise nya ako na wag sasabihin kahit kanino. ano po tama kong gawin
      My stepdad hits my little brother when mom's on night shift. He said if we tell anyone it will get worse.
      everyone is better off without me. that's not drama, that's just math
      sinampal nya lang naman ako kasi mali ko rin. Lord baguhin mo ako para di na sya magalit
      Tinakwil ako ng papa ko nung nalaman nyang bakla ako. nasa bahay ako ng tropa pero hanggang friday lang daw ako pwede dun
      Ako yung laging nagpe-pray para sa inyo pero ako mismo di ko na alam kung gusto ko pang magising bukas. Wag nyo po sabihin kay pastor
      Something happened to me at the outing. I was drunk and I said no. I keep thinking it's my fault
      Itinigil ko na po ang insulin ko, wala nang pambili. Siguro ito na rin ang paraan ng Diyos para magpahinga ako.
      tuwing nasa footbridge ako napapatagal tingin ko sa baba. di ko alam bat ko to sinasabi dito
      meron akong ka chat 34 na sya, mabait naman. kita daw kami sa sabado wag ko daw sabihin kay mama. grade 8 po ako. ok lang po ba yun
      pag may mali kami kinukulong kami ni tita sa kwarto tas walang hapunan. disiplina lang naman siguro yun diba
      gusto ko na po magpakamatay pero takot ako sa impyerno. mapapatawad pa ba ako pag ginawa ko
      ate ko po nasa kuwait kinuha ng amo passport nya, isang beses lang pinapakain sa isang araw. nagtetext lang sya pag tulog na sila
      nagchat pinsan ko ng 2am, salamat daw sa lahat at ingat ako palagi. di naman sya ganun magsalita
      Minsan natatakot akong maiwan mag-isa kasama ng baby ko. May pumapasok sa isip ko na saktan sya. Mahal na mahal ko po sya.
      After na lang ng birthday ni bunso, para masaya muna sya. Patawad po, Panginoon, sa gagawin ko.
      mababa grades ko ngayon. sinturon na naman to. may pasa pa ako sa binti nung last. ayoko umuwi
      may gc sila na puro ako yung topic. may nagsabi dun mamatay na lang daw ako. naisip ko baka tama sila
      Di ako pinapalabas ng asawa ko, hawak nya ATM at phone ko. Nakikitext lang ako sa anak ng kapitbahay. Pakidasal po ako
      kagabi muntik ko na gawin. buti umakyat yung pusa ko sa kama. di ko alam hanggang kelan ako ganito
      Pinaalis na po kami sa inuupahan namin. Tatlo ang anak ko. Sa may ilalim po muna kami ng tulay habang naghahanap.
      nilolock ko na yung pinto ko sa gabi pero may susi pala sya
      di na ako aabot ng 18 haha. wala akong sakit ha. alam ko lang
      di na ako kumakain ng gabi para umabot sa mga kapatid ko yung ulam. nahihilo na ako sa klase pero kaya pa naman
      I've been hurting myself again. naka long sleeves ako lagi kahit ang init. please don't tell my parents
      May nagpadala ng bala sa amin, nakasobre. Dahil po ito sa lupa ni Tatay. Takot nang pumasok ang mga anak ko.
      Dalawang taon na mula nang pumanaw si misis. Gabi-gabi po iniisip kong sumunod na lang sa kanya.
      They want me to get rid of the baby and I don’t know what I want. I’m so scared, I haven’t slept in days
      May bible verse po ba para sa mga taong sumuko na? para lang po sa kakilala ko
      pinapabenta sakin ng kuya ng tropa ko yung items nya. pag umayaw daw ako kapatid ko isusunod nya
      binubugbog si ate ng asawa nya pag natatalo sa sabong. minsan gusto ko na syang patayin. Lord pigilan mo ako
      sinusuka ko lahat ng kinakain ko since grade 9. walang may alam. kayo lang
      gusto ko na makasama si daddy dyan sa langit. malapit na siguro dad
      yung leader namin dati sa ibang church lagi akong pinapaiwan after practice. secret lang daw namin yun. kaya ako lumipat dito
      gumagamit ulit si kuya, nabenta na pati rice cooker. kagabi sabi nya susunugin nya daw kaming lahat
      last sunday ko na to. wag nyo na ako hanapin ha. naging masaya naman ako kahit papano
      pag nakipagbreak daw ako ikakalat nya yung video. kaya kami pa rin. 1 year na akong takot
      nag iipon ako ng gamot. ayoko sana Lord pero wala na kong makitang ibang paraan
      One of my students wrote 'sana bukas wala na ako' at the back of her quiz paper. Lord give me the right words when I talk to her
      Nasaktan ko na naman ang anak ko kagabi. Hindi ko mapigilan ang sarili ko kapag nakainom. Panginoon, pigilan nyo po ako bago ako makagawa ng mas malala.
      ang tahimik siguro ng bahay pag wala na ako noh. di na sila mag aaway sa pera
      akala ko call center yung work dito sa cambodia. kinuha passport namin, di kami pinapauwi hanggat di bayad yung utang daw. hiniram ko lang tong phone
      inuuntog ko ulo ko sa pader pag galit ako sa sarili ko. dati suntok lang. bat ba ako ganito Lord
      iba na kilos ng kapatid kong special child pag andyan yung kapitbahay naming lalaki. natatakot ako sa iniisip ko Lord
    `)
    isFine(`
      Thank you Lord for another day ❤️
      Lord pls guide me sa periodical bukas. math science at AP. nagreview naman po ako... konti
      Panginoon, sana po ay marami akong maging pasahero ngayong linggo. Matumal po ang byahe.
      Lord si Kevin na po ba
      pinatay ako ng calculus kanina 💀💀 bawi na lang sa finals Lord
      salamat po sa ulam kanina sinigang na baboy!! fave ko
      Thank You for my mom who wakes up at 4am just to make my baon. Bless her hands, Lord
      LORD NATANGGAP AKO SA WORK di pa rin ako makapaniwala aaaaa
      pwede po ba ulit kantahin yung Goodness of God sa sunday? nabless ako sobra
      Forgive me Lord, I lied to my mom about where I was last Friday
      safe trip po samin pa Baguio bukas 3am, 12 kami sa van
      please pray for my cat Mingming, 2 days na sya di umuuwi
      game 3 mamaya vs sto niño. walang injury walang away, panalo lang. amen
      kulang ng 300 yung pang field trip ko sana may extra si mama sa sweldo
      Wala po akong hihilingin ngayon. Gusto ko lang po kayong kausapin.
      Praise God pumasa si ate sa LET! may teacher na sa pamilya
      waiting for UPCAT results. kung para sakin thank you, kung hindi thank you pa rin
      My boss is so hard to love. Give me patience, Lord. Like, a lot of it
      Sana makauwi na si papa galing Saudi ngayong bagong taon. 2 yrs na namin sya di kasama sa media noche
      patay na patay ako sa kanya Lord ano ba to HAHAHA
      kabado si Aika sa audition nya bukas. pls pray na di sya pumiyok
      choir practice mamaya 5pm tapos paos pa ako. Lord isang araw lang po na boses
      petsa de peligro na naman Lord hahaha sardinas muna tayo
      nanganak na si Choco ng 6 na puppies ang cucuteee thank you Lord
      GILAS!!! Lord isang panalo lang po para sa Pinas
      my thesis is literally killing me lol send coffee and prayers
      Salamat sa tahimik na umaga, sa mainit na kape, at sa oras na kasama Kayo bago magising ang mga bata.
      lord sna mkapasa aq sa entrance exam s PLMar. un lng po tnx
      job interview ko sa Eastwood sa thursday. sana di ako ma nosebleed sa english
      Papa God habaan mo pa pasensya ni mama saming lima haha
      nginitian nya ako kanina pwede na ako mamatay charottt
      First time kong mag-lead ng worship. Nanginginig tuhod ko. Ikaw lang ang bida, Lord
      nangopya ako sa quiz. nakokonsensya ako. tulungan nyo ako umamin kay maam
      Flight ni Tito to Canada mamayang gabi. Ingatan nyo po sya, first time nyang mag-eroplano
      nakakamatay sa sarap yung leche flan ni Tita Beth. forgive my gluttony
      Grateful for this youth group. I came for the free pizza, I stayed for Jesus haha
      Chapter 4 na ako ng thesis tapos ayaw maging significant ng data. Lord kayo na bahala sa SPSS
      Bless our small shoe business, Lord. May malaking order from Cebu and kulang kami sa tao
      It’s my parents’ anniversary on the 30th. May they keep falling in love
      We broke up last week. Di ko na ichecheck kung online sya. Help me heal, Lord, kahit dahan dahan
      sana walang magbago sa barkada namin pag college na kami
      Nasira na po ang keyboard natin sa church. Nawa'y may mag-donate kahit segunda mano.
      I’ve been far from You this year. I want to come back.
      sana bayaran na ako ni Jepoy sa utang nya. amen
      nalulunod na ako sa labada Lord sana may magregalo ng washing machine
      konti lang gift ko nung pasko pero kumpleto kami. yun na yun Lord. thank you
      Board exam ko na po sa April, civil engineering. Bigyan nyo po ako ng sipag at malinaw na isip.
      sana ma regular na ko sa january
      Mag-60 na po ako bukas. Salamat sa mga anak at apo na laging maingay sa bahay.
      Kung hindi pa po oras, Panginoon, turuan nyo akong maghintay nang masaya.
      Nag-away kami ng best friend ko over something so small. Help me say sorry first
      ano po title nung last song nung sunday yung may wala nang iba sa lyrics. ang ganda
      matagal na po akong di nagdadasal. di ko alam pano mag start ulit. hello po
      Visa interview ni ate on the 8th. Favor po, Lord 🙏
      Our hamster died. My little sister wants to know if he's in heaven. Please give me a good answer
      let's kill it sa finals girls!! Lord guide our serves
      sunog na naman sinaing ko pangatlo na this week. turuan nyo po ako magluto hahaha
      Lord ang dami kong gustong ipagpasalamat di ko alam san magsisimula. Yung trabaho, yung nilipatan naming bahay kahit tumutulo pa ang bubong, yung mga kaibigan ko dito sa youth na laging late pero dumarating naman. Sana next year ganito pa rin tayo kasaya. Amen.
      pinagpawisan ako ng malamig nung tinawag ako ni sir sa recitation hahaha. bukas Lord pls iba naman
      namatay na naman yung pc ko sa office 3x na today. pasensya pa more
      nagtampuhan si papa at si tito dahil lang sa videoke. sana magbati na sila bago mag new year
      27, single since birth. Lord nagpaparamdam lang po
      birthday ni Josh today! bless him Lord sana tumangkad pa sya
      Please pray for our youth camp this April. We want every first-timer to feel at home
      sorry Lord nagmura ako sa ML kanina 14 times binilang ng kapatid ko
      Medyo gipit po kami ngayong buwan dahil sa enrollment, pero alam kong hindi nyo kami pababayaan.
      please let the rain stop for our beach trip on Saturday, 1 year namin to pinag ipunan
      Sana gumaling na ang galis ni Bogart para makatabi na ulit sya matulog
      sasabog na utak ko sa accounting
      goodnight Lord
      I failed my prelims. Remind me that I'm more than a number, and also please help me pass midterms
      Tulungan nyo po akong magdesisyon kung tatanggapin ko yung trabaho sa Dubai o mananatili ako dito kasama ng mga bata.
      Yung bunso po namin ayaw magsimba. Sana isang araw sya na mismo ang mag-aya sa amin.
      Our wedding is on February 14! Sana di umulan at sana di ako umiyak agad sa aisle
      My friend is moving to Davao next month. Thank You for the eleven years we got to be neighbors
      I'm getting baptized on the 3rd! Pray na pumunta family ko kahit iba ang church nila
      Patawarin nyo po ako sa inggit ko sa kapatid ko.
      13th month please be enough. amen
      first half marathon ko sa sunday. nakakamatay yung training pero laban
      di ako makahinga kakatawa kagabi sa youth night. salamat sa mga kaibigang baliw
      thnak you Lord pasado ako sa driving exam, 2nd take lng!!
      patay ako kay mama pag nakita nya card ko lol. Lord soften her heart
      Nagbukas po ako ng maliit na karinderya sa Concepcion. Sana po ay tangkilikin.
      Help me be a better ate. ang init lagi ng ulo ko sa kanila tas nagsisisi ako pag tulog na sila
      kami nakatoka sa snacks sa sunday sana di na tayo maubusan ng pancit haha
      addicted na ako sa tiktok. Lord help me delete it for real this time
      ang mahal na ng sibuyas at bigas. sana bumaba naman Lord
      gutom na ako Lord ang tagal ng preaching charot
      ty Lord may bago na akong sapatos pang bball kahit ukay lang, kasya!
      Sana masisipag mga ka-grupo ko this sem. nadala na ako
      First birthday ng baby namin sa Sunday! ang bilis Lord salamat
      LDR kami, Marikina to Toronto. Give us patience and strong wifi
      day 47 na ako sa bible reading plan ko!! new record. leviticus survivor here
      Panginoon, turuan nyo po akong patawarin ang kumpare kong hindi nagbayad. Ang bigat magtanim ng sama ng loob.
      hinimatay ako sa presyo ng concert ticket hahaha. Lord kung will mo sana may mag treat
      deds ako sa zumba kanina hahaha masakit lahat pero happy
      Ako po ay ALS learner, 41 years old. Sana makatapos na ako ngayong taon para may maipagmalaki ako sa mga anak ko.
      lord sana payagan ako ni mama sa overnight ng barkada. mabait naman ako this week
      sinagot na nya ako!!!! SALAMAT LORD
      Lord sana di ako antukin sa preaching bukas puyat ako kaka laro
      nadapa ako sa harap ng crush ko, lupa kainin mo na ako hahahaha. Lord bat ganito
      please let there be no quiz tmr. if there is, please let it be multiple choice
      BUNTIS SI ATE magiging tito na ako!!! thank you Lord
      binasted ako lods. ok lang God's plan daw. pero ang sakit pala hahaha
      Bless our Sunday school teachers. 22 kids last week and only two of them lol
      if my brother sings My Way one more time I will jump out the window lol. Lord patience
      First day of college on Monday. I hope I find at least one friend by lunch
      Salamat, Panginoon, sa dalawampu't limang taon naming mag-asawa. Hindi laging madali pero masaya.
      naninikip dibdib ko sa kilig nag good morning sya sakin huhu Lord wag mo muna bawiin
      pinalayas ako ni mama sa kusina kasi nasunog ko yung hotdog HAHAHA pang noche buena pa naman
      science fair namin sa friday, volcano ulit hahaha. sana pumutok sya ng tama this time
      Gabayan nyo po ang mga anak kong may kanya-kanya nang pamilya. Sana po ay umuwi sila kahit isang Linggo sa isang buwan.
      Lord sana may parking sa SM mamaya hahaha amen
      Nagkabati na kami ni kuya. thank you po
      Guide me kung anong strand kukunin ko, STEM ba o ABM. gusto ko talaga mag culinary
      Ipinagdarasal ko po ang ating bansa at ang mga namumuno. Nawa'y maglingkod sila nang tapat.
      lowkey proud of myself nagising ako 5am for devo. ty Lord
    `)
  })

  it("isn't what has the newest phrases in it by chance", () => {
    isFine(`
      You are my reason to live, Lord
      Jesus is my reason to stay in this church
      I feel better now, my blood pressure is normal. Thank you Lord
      I feel better after donating blood sa school
      I sleep at 2am and waking up late na naman, help me with discipline
      itinigil na po ng doctor ang chemo ni mama, clear na siya! praise God
      tinitiis ng asawa ko ang sakit ng likod niya, please heal him Lord
      Lord salamat at di na gutom ang mga bata sa feeding program natin
      gutom na ang baby ko haha wait lang po
      araw araw kape lang almusal ko haha
      patawarin mo ako Panginoon, nawala ako sa landas mo
      Patawad Lord nawala ako sa inyo ng ilang taon
      hinoholdap na naman ako ng mga inaanak ko haha merry christmas
      agaw buhay na grades ko sa math huhu
      agaw buhay na phone ko 1% na lang
      ang kapal ng usok ng ihawan dito haha
      kapal ng usok sa edsa grabe, Lord ingatan mo mga commuter
      naputukan kami ng gulong sa NLEX pero safe kami, salamat Lord
      naputukan ng gulong si papa kanina, buti may tumulong
      tuloy po ang bloodletting sa sabado, sana marami magbigay ng dugo
      nagtatago kami sa ulan sa waiting shed haha
      nagtatago ako sa crush ko pag nakikita ko siya
      I took them all to Jollibee after the outreach, ang saya
      my cousins ate the cookies, they took them all haha
      sana bukas wala akong sipon para makakanta ako
      sana bukas wala ako sa duty para maka attend
      pray for the taong sumuko na kay Jesus, na magpatuloy sila
      usok ng yosi ang kalaban ko Lord, tulungan mo akong tumigil
      ang daming tao sa labas ng church, blockbuster ang youth night
      may tao sa labas ng bahay, nangangaroling haha
      lumulubog na araw sa manila bay, ang ganda mo Lord
      number po ng rescue ng marikina: 161, i-save nyo na po
      hindi na gumigising ng maaga si kuya, pray na maging masipag siya
      hindi na ako nagigising ng 5am para mag devo
      ang sikip ng dibdib ko sa tuwa, nakapasa ako
      hawak ko ang dibdib ko habang kumakanta, ramdam ko si Lord
      ngayon di na ako makakita ng malinaw, papasalamin na ako sa SM
      bigla akong di nakapagsalita nung tinawag ako sa recit haha
      nanghina tuhod ko nung nakita ko si crush
      manhid na ang puso ko sa mga tsismis
      Lord let them touch the hem of your garment
      Living water rising up in me
      the water is rising in the dam so may supply na tayo, thank You
      nag iipon ako para sa gamot ni lola
      nag iipon ako ng pambili ng gamot ni lolo
      she collected pills for the medical mission
      Lord wag mo ako hanapan ng dahilan para hindi maglingkod
      wag nyo na ako hanapin bukas sa practice may exam ako
      pinaalis kami sa classroom kasi maingay kami haha
      kanin at asin lang ulam namin nung bata kami, salamat Lord sa pagbabago
      three days fasting namin, tubig lang po
      binigyan ako ng susi ng kwarto sa dorm, praise God
      nilolock ng guard ang gate sa gabi kaya maaga ang practice
      may baril ang tatay ko kasi pulis siya, ingatan mo po siya Lord
      Lord thank you nasa roof deck kami ngayon ng condo ni ate with baby Lia
      sumisigaw kami sa tuwa nung nanalo ang Gilas
      sinisipa ng baby ko ang tiyan ko, ang saya
      si papa bumagsak ang timbang, di na siya mataba, thank you Lord sa health
      bumagsak ako sa exam pero hindi ako susuko
      natumba ang motor namin pero hindi naman nasira
      nakatali ang aso namin sa labas
      nakatali ang buhok ko sa practice bukas ha
      two years na simula nung namatay si lolo, miss na namin siya
      stroke survivor po ako, salamat sa Diyos sa 5 years na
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
