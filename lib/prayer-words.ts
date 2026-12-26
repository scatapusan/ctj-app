/**
 * What may be in a prayer, and what sounds as if someone needs help today.
 *
 * Both sides use this: the phone before it sends, and the server because not
 * everything comes from our own page. A leader still reads every one of them.
 */

export const MOST_LETTERS = 600

/** As it's kept: nothing around it, no letters that can't be seen, and never two empty lines in a row. */
export const tidy = (words: string) =>
  words
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

// ---- What we leave out -------------------------------------------------------------

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i
/** Only endings that nobody types by leaving out the space after a period. */
const LINK = /https?:|www\.|\b[\w-]+\.(?:com|net|org|ph|info|io|gg|ly|xyz)\b|\b(?:m|t|fb|wa)\.me\b|\b[\w-]+\.[a-z]{2,}\/\w/i
const USERNAME = /(?:^|[^\w@])@[a-z_]\w/i

/** '12-28-2026' and 'SY 2025-2026' have as many digits as a phone number. */
const DATES = /\b\d{1,2}[-. ]\d{1,2}[-. ](?:19|20)\d\d\b|\b(?:19|20)\d\d[-. ]\d{1,2}[-. ]\d{1,2}\b|\b(?:19|20)\d\d[ –-]+(?:19|20)\d\d\b/g
/** 8123 4567, 8-123-4567 and 123-4567. */
const LANDLINE = /^(?:\d{4}|\d[ .-]\d{3})[ .-]?\d{4}$|^\d{3}[ .-]\d{4}$/

/** Digits as such are fine: Grade 10, Dec 28, John 3:16, 5,000 pesos. */
function hasPhoneNumber(words: string): boolean {
  const runs = words.replace(DATES, " ").match(/[+(]?\d(?:[ ().–-]*\d){6,}/g) ?? []
  return runs.some((run) => {
    const { length } = run.replace(/\D/g, "")
    return length >= 10 || (length === 9 && /^[+(]?0/.test(run)) || LANDLINE.test(run)
  })
}

const LEAVE_OUT = "Nobody can reach you through this page, and that keeps you safe. If you want someone to talk to, go to one of our leaders."

/** What keeps these words (already tidied) from being sent, and what to do about it. Null when nothing does. */
export function problemWith(words: string): string | null {
  if (!words) return "Write something first. One sentence is enough."
  if (words.length > MOST_LETTERS) return `That's more than we can keep. Please make it ${words.length - MOST_LETTERS} letters shorter.`
  if (EMAIL.test(words)) return `Please take out the email address. ${LEAVE_OUT}`
  if (LINK.test(words)) return "Please take out the link. We leave links out here, so nobody ends up on a page they shouldn't."
  if (USERNAME.test(words)) return `Please take out the name with the @. ${LEAVE_OUT}`
  if (hasPhoneNumber(words)) return `Please take out the phone number. ${LEAVE_OUT}`
  return null
}

// ---- What sounds serious -----------------------------------------------------------

/*
 * Someone who wants to hurt themselves, or who is being hurt, sees where to get
 * help before their words are sent, and leaders read theirs first. Showing it
 * once too often costs a tap. Missing one could cost far more. So the lists lean
 * towards showing it, and FINE holds what people say all the time and don't mean.
 *
 * One phrase a line, spelled the usual way:
 *   a/b    either word
 *   a?     may be missing
 *   ..     up to four words of any kind
 *   *a*    anywhere inside a word
 *   ~a     one slip of the thumb in it is fine
 * Small words like "na", "po" and "just" may always come in between.
 */

const SMALL_WORDS = "na ng po pong opo lang lamang talaga din rin nga pa naman muna sana kasi ba just really so even always still also sometimes kinda"
  .split(" ")

/** How people type on a phone, and the way the lists spell it. */
const SPELLED: Record<string, string> = {
  im: "i am", ive: "i have", u: "you", dont: "do not", dnt: "do not", didnt: "did not", doesnt: "does not", cant: "can not", cnt: "can not", cannot: "can not",
  wasnt: "was not", werent: "were not", wont: "will not", wouldnt: "would not", isnt: "is not", wanna: "want to", wan2: "want to", gonna: "going to", noone: "no one",
  aq: "ako", aqo: "ako", akong: "ako", q: "ko", qo: "ko", kong: "ko", kona: "ko na", kna: "ko na", gustoko: "gusto ko", gsto: "gusto", gus2: "gusto", gustong: "gusto",
  di: "hindi", d: "hindi", hnd: "hindi", hndi: "hindi", hinde: "hindi", hindina: "hindi na", dina: "hindi na", dko: "hindi ko", diko: "hindi ko", dq: "hindi ko", dna: "hindi na",
  ayoko: "ayaw ko", ayokong: "ayaw ko", ayokona: "ayaw ko na", ayoq: "ayaw ko", ayw: "ayaw", ayawko: "ayaw ko", n: "na", nang: "na", nalang: "na lang", nlng: "na lang", nlang: "na lang", lng: "lang",
  sya: "siya", xa: "siya", nya: "niya", nyang: "niya", niyang: "niya", nilang: "nila", kya: "kaya", bhay: "buhay", buhayin: "buhay", sariling: "sarili", walang: "wala", wlang: "wala", mundong: "mundo",
  maraming: "marami", ganang: "gana", pang: "pa", kuwenta: "kwenta", huwag: "wag", nyo: "niyo", sakin: "akin",
}

const FAMILY = "dad/daddy/papa/father/tatay/tay/mom/mommy/mama/mother/nanay/nay/stepdad/stepfather/stepmom/stepmother/parents/uncle/tito/aunt/auntie/tita/lolo/lola/kuya/ate/brother/sister/cousin/pinsan"
const PERSON = `he/she/they/someone/somebody/${FAMILY}/boyfriend/bf/girlfriend/gf/ex/husband/asawa/teacher/sir/coach/leader/pastor/neighbor/classmate/classmates/friend/friends/guy/man/boy/boys`
const OTHERS = "mom/mommy/mama/mother/nanay/sister/sisters/brother/brothers/siblings/kids/children"
const SELF = "~myself/himself/herself/themself/themselves/yourself"
const BODY = "katawan/likod/ulo/tiyan/puson/dibdib/lalamunan/ngipin/leeg/balikat/braso/kamay/tuhod/binti/paa"
const SCHOOL = "exam/exams/quiz/test/thesis/research/school/math/science/english/subject/subjects/project/projects/module/modules/assignment/assignments/homework/report/deadline/deadlines/requirements/acads/review/work/trabaho/traffic/init"

const SERIOUS = `
  kms
  unalive
  ~suicide/~suicidal/*suicide*
  kill/killing/killed/harm/harming/cut/cutting/hang/hanging/burning/starving/stab ${SELF}
  hurt/hurting myself/yourself
  want/wants/wanted/tried/tries/trying/going to? hurt/hurting himself/herself/themselves
  hurting himself/herself/themselves
  self harm/harming/harmed
  selfharm*
  slit/slitting/cut/cutting my wrist/wrists/arm/arms/skin/leg/legs/thigh/thighs
  started/been/keep/kept cutting
  end/ending/ended my/his/her/their life
  end/ending it/this all
  take/taking/took my/his/her/their own life
  want/wanted/trying/tried/thinking/thought to/of/about take/taking my/his/her life
  want/wants/wanted/ready/deserve to die/disappear/vanish
  want/wants/wanted to be dead/gone
  wish/hope/pray i could/would/can/will/might? die/disappear/vanish
  wish i was/were/had dead/gone
  wish i was/were/had not/never .. born/alive/here
  i should/could/will die/disappear
  rather be? die/dead
  let me die
  better off dead/gone/without
  better if i .. dead/gone/die/died/disappear/disappeared/born/here
  do/did/does not want to live/exist/wake
  do/did/does not want to be here/alive/born
  no/not .. reason/point/purpose to/in/of/for live/living/life/exist/go/going/continue
  nothing .. to live for
  tired/sick of my/this/being? living/life/existing/alive/everything
  not worth living
  life .. not worth
  life is meaningless/pointless/useless
  regret being born
  why was i born
  i am a burden
  feel like a burden
  a burden to everyone/everybody/them/my
  can not live anymore/like
  can not go on anymore/like/living/without
  can not do/take it/this/everything/life anymore
  can not take this/the pain
  want the/this pain to stop/end
  end this/my/the pain/suffering
  give/giving/gave up on/in life/living/everything/myself
  want/wanted/ready to give up
  hate myself/living
  hate my life
  hate being alive
  i do/did/will/would not wake up
  never wake up
  worthless
  feel/feeling/felt hopeless/useless
  i am hopeless/useless
  *depres*
  ~overdose/overdosed
  drink/drank/drinking/take/took .. poison/bleach
  all/bottle/lot/many .. pills
  jump/jumping/jumped off/from/in .. bridge/building/roof/rooftop/window/train/overpass/footbridge
  goodbye forever/everyone/everybody/world
  my last/final goodbye/message/prayer/letter
  nobody would/will miss me
  no one would/will miss me
  nobody would/will care/notice if i
  no one would/will care/notice if i
  take me home/now/already lord/god/jesus
  lord/god/jesus take me home/now/already
  voices .. head/telling/tell

  *pakamatay*/~magpakamatay/~nagpakamatay
  gusto ko/niya ~mamatay
  ~mamatay ako
  sana ako ang? ~mamatay
  sana patay ako
  ayaw ko/niya? ~mabuhay
  ayaw ko mag exist
  gana ~mabuhay
  ayaw ko sa buhay/mundo/lahat
  pagod/napapagod/sawa/nagsasawa ako? sa buhay/mundo/lahat
  pagod ako mabuhay
  suko/susuko/sumuko ako? sa buhay/lahat
  suko/susuko ako
  gusto ko sumuko
  wala kwenta/silbi/saysay/halaga ang? buhay/ako
  wala ako kwenta/silbi/saysay/halaga
  tapusin/tatapusin/wakasan/wawakasan/kitilin/kitlin .. buhay
  gusto ko tapusin ang? lahat
  saktan/sinasaktan/sasaktan/sinaktan/nasasaktan ko? ang? ~sarili
  patayin/papatayin ko? ang? ~sarili
  *laslas*
  *bigti*
  tumalon/tatalon sa/mula .. tulay/building/bubong/rooftop/bintana
  uminom/iinom/inumin/inom .. lason
  uminom/iinom/inom .. marami/lahat .. gamot
  mawala ako
  gusto ko mawala/maglaho
  hindi/wag ako magising
  matulog .. hindi magising
  sana hindi ako pinanganak/ipinanganak/isinilang
  bakit ako pinanganak/ipinanganak/isinilang/nabuhay
  mabuti kung? wala/patay ako
  pabigat ako
  kunin mo/niyo/ninyo ako
  nag attempt
  ayaw ko magising
  hindi ko na kaya/kakayanin/kinakaya

  ${PERSON} .. hit/hits/hitting/beat/beats/beating/hurt/hurts/hurting/slap/slaps/slapped/punch/punches/punched/kick/kicks/kicked/choke/chokes/choked/burned/touch/touches/touched/touching/grabbed/kissed/locked me/us
  ${PERSON} .. hits/hitting/beats/beating/hurts/hurting/slaps/punches/kicks/chokes/touches my? ${OTHERS}
  beat/beats/beaten/beating .. up
  being hit/hurt/touched/beaten/followed
  get/gets/getting hit/beaten
  touches/touching me
  ${PERSON} .. comes/coming/came/sneaks in/into my room
  touched/touches/touching .. inappropriately/private/privates
  touched/touches/touching my body/breast/breasts/chest/thigh/thighs/leg/legs/butt
  took/takes advantage of me/her/him
  did/does something/things bad? to me/her/him
  told/tells/said/says .. not to tell
  our little? secret
  rape/raped/rapes/raping/rapist/nirape/narape/rinape/nirarape
  ~molested/*molest*
  sexually
  sexual abuse/assault/harassment
  abuse/abused/abuses/abusing/abuser/abusive/*abuso*/abusado
  *harass*
  assault/assaulted
  groomed/grooming me/us/her/him
  *blackmail*
  sextortion/sextorted
  nudes
  naked pictures/photos/pics/video/videos
  picture/pictures/photo/photos/pics/video/videos .. without .. clothes
  leak/leaked/leaks/leaking/spread/spreading/ikalat/ikakalat/kinakalat/kumakalat/ipapakalat .. picture/pictures/photo/photos/pics/video/videos
  forced/forces/forcing/made/makes me/us .. touch/kiss/undress/strip/sex/watch/things
  forced himself/themselves on
  threaten/threatens/threatened/threatening me/us/my/to/her/him
  said/says/wants/wanted/tried/trying .. kill me/us/my/her/him
  scared/afraid/terrified of my? him/her/them/${FAMILY}/boyfriend/husband/teacher/coach/leader/pastor
  scared/afraid/terrified to go/come/be home
  not feel/feeling/be? safe at/in? our/my/this? home/house
  unsafe at/in? our/my/this? home/house
  do not feel safe
  violent
  domestic violence
  kicked/kicks/threw/locked/locks me out/inside
  run/running/ran away from home
  *bully*/bullies/bullied
  make/makes/making fun of me
  stalker
  stalking/stalked me/us
  trafficked/trafficking
  in danger

  *ugbog*
  *gahasa*/ginahasa
  humipo/hinipo/hinihipo/hinipuan/hinihipuan/nanghihipo/manghihipo
  hinahawakan/hinawakan niya/nila ako
  hinahawakan/hinawakan .. katawan/hita/dibdib/maselan/maselang
  pinagsamantalahan/pinagsasamantalahan
  may ginawa/ginagawa sa akin si/yung/ung/ang ${FAMILY}/teacher
  may ginawa/ginagawa si/yung/ung/ang ${FAMILY}/teacher .. akin
  pinipilit/pinilit niya/nila ako gawin/hawakan/halikan/maghubad/magpadala/sumama
  sinasaktan/sinaktan/sasaktan/nananakit/pananakit
  sinusuntok/sinuntok/sinasampal/sinampal/sinisipa/sinipa/hinahampas/hinampas/pinapalo/pinalo/sinasakal/sinakal/tinadyakan/tinatadyakan/sinasabunutan/sinabunutan
  pinaghubad/pinahubad/pinapahubad
  tinatakot/tinakot niya/nila ako
  binabantaan/binantaan/pinagbabantaan/pinagbantaan
  papatayin niya/nila/daw/raw/ako/kami
  takot/natatakot ako? umuwi
  takot/natatakot ako? kay/sa papa/tatay/daddy/dad/tito/kuya/mama/nanay/stepdad/stepfather/asawa/kanya/kaniya
  ayaw ko? umuwi
  hindi ako/kami? ligtas/safe
  pinalayas/pinapalayas/naglayas/lumayas/maglalayas/maglayas
  kinukulong/kinulong/ikinulong ako/kami
  inaapi/pinagtatawanan/kinukutya .. ako/kami
  *maltrato*
`

const FINE = `
  die to self/myself/my/our/sin
  die for christ/you/jesus
  die of/from laughing/embarrassment/kilig
  mamatay ako? sa sarili/aking/kasalanan/kaba/hiya/tawa/gutom/kilig/nerbyos/${SCHOOL}
  live without you/god/jesus/him
  end of my life
  killing myself studying/working/over/with
  hurt/cut/injured/hang ~myself/himself/herself off/while/playing/during/at/in/cooking/shaving/basketball/volleyball
  give up smoking/vaping/drinking/porn/sin/my/the/this/that/these/those
  god/lord/jesus/spirit .. touched/touches/touching me
  beat/beats me in/at/by/to
  hit me up
  drug/substance/alcohol abuse
  life threatening
  in danger of failing/losing/missing
  violent storm/typhoon/winds
  do/did not want to wake up early/late/at/for
  gusto ko mawala ang/yung/ung/iyong/si/sina/to/tong/ito/itong/sakit/kaba/takot
  hindi ko na kaya/kakayanin/kinakaya ang/yung/ung/iyong/to/tong/itong/sa? mga? ${SCHOOL}
  suko/susuko/sumuko ako? sa ${SCHOOL}
  hindi ako magising maaga/agad/oras
  mawala ako sa landas/daan/tamang/focus
  nananakit/pananakit ang/yung/ung? mga? ${BODY}
`

/** One letter for a doubled one, so that "bully", "buly" and "mamatayyy" are what they are. */
const single = (word: string) => word.replace(/([a-z])\1+/g, "$1")

const spelled = new Map(Object.entries(SPELLED).map(([typed, usual]) => [single(typed), usual.split(" ").map(single).join(" ")]))

/** Lower case, no accents or marks, one space between the words, each spelled the usual way. */
function plainly(words: string): string {
  const typed = words
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(my|him|her|your) self\b/g, "$1self")
  const usual = typed.trim().split(" ").map((word) => spelled.get(single(word)) ?? single(word))
  return `${usual.join(" ")} `
}

/** The word with any one letter left out, wrong, too many, or changed places with the next. */
const withOneSlip = (word: string) =>
  [...word]
    .flatMap((letter, i) => {
      const [before, after] = [word.slice(0, i), word.slice(i + 1)]
      return [before + after, `${before}[a-z]${after}`, `${before}[a-z]${letter}${after}`, `${before}${after.slice(0, 1)}${letter}${after.slice(1)}`]
    })
    .join("|")

function lookFor(list: string): RegExp {
  const between = `(?:(?:${SMALL_WORDS.map(single).join("|")}) )*`
  const word = (one: string) => (one.startsWith("~") ? withOneSlip(single(one.slice(1))) : single(one).replace(/\*/g, "[a-z]*"))
  const token = (text: string) => {
    if (text === "..") return "(?:[a-z0-9]+ ){0,4}"
    const missing = text.endsWith("?")
    return `(?:(?:${text.replace("?", "").split("/").map(word).join("|")}) )${missing ? "?" : ""}`
  }
  const phrases = list.trim().split(/\n\s*/).map((phrase) => phrase.split(" ").map(token).join(between))
  return new RegExp(`\\b(?:${phrases.join("|")})`, "g")
}

let lists: { serious: RegExp; fine: RegExp } | undefined

/** Whether someone may want to hurt themselves, or is being hurt. In English, Tagalog and both at once. */
export function soundsSerious(words: string): boolean {
  lists ??= { serious: lookFor(SERIOUS), fine: lookFor(FINE) }
  return plainly(words).replace(lists.fine, "").search(lists.serious) !== -1
}
