import { PEOPLE, STORIES } from "@/lib/bible/people"
import type { Results } from "@/lib/bible/search"
import { versionNamedIn } from "@/lib/bible/version-named"
import { single } from "@/lib/plain-words"
import { FAMILY, PLEASE_HELP } from "@/lib/serious-phrases"
import { inPhrases, likeSerious, listenTo, onlyAsksForHelp, readPhrases, whatIsSerious } from "@/lib/sounds-serious"

/**
 * Somebody types what hurts into the first box they see, and that may be the
 * Bible's. A search would say "check the spelling" to "how to die painlessly".
 *
 * A prayer is always about somebody's own life. A search mostly isn't: "harassed
 * and helpless" is Matthew 9. So words that are in the Bible too have the help
 * beside the verses, and only what nobody looks for has it in their place.
 */
export type Help = "first" | "beside" | null

/** Said about themselves it's no verse, though its words are. */
const ABOUT_ME = `
  i am/feel/felt .. worthless/bruised/harassed
  i am/feel .. in danger
  someone/somebody/man/guy/stranger .. following/follows/followed me
  i am bleeding
  dinudugo ako
  i am/feel .. unsafe
  i am/feel .. not/never safe
  *harass* me/ako
  told/tells/said/says me/us .. not to tell/say
`

/** Here it's all they say. In a prayer, math will kill me and the doctor gave her sleeping pills. */
const ONLY_IN_A_SEARCH = `
  noose/lason/muriatic/lethal/nakakamatay/cytotec/pampalaglag
  rat poison
  silver cleaner
  bought/have .. pills
  how many/much .. pills/biogesic/paracetamol/tablets
  ilan/ilang .. pills/biogesic/paracetamol/tableta
  have a? rope
  rope .. hang
  how deep to cut
  where to cut
  want to cut $
  blade .. wrist/wrists/pulso
  gusto ko tumalon
  sulat .. pamamaalam
  bye world
  this is goodbye
  last/final night of my life
  is my last night
  last night ko
  huli gabi ko
  wala ako dahilan/rason $
  tapusin ko lahat $
  tao/lalaki sa labas .. bahay/bintana/gate
  humahabol .. akin/amin
  hinahabol ako/kami $
  hindi ako/kami makalabas $
  secret .. namin/natin
  not breathing
  hindi siya? humihinga
  hindi siya? gumigising
  not waking/wake up $
  weary of my life
  take away my life
  would not live
  cursed/perish .. i was born
  soul .. strangling
  cared for my soul
  died i not
`

/** In a prayer these say a lot. Here they're John 8:12, Matthew 24:36 and Isaiah 42:3, or a verse for somebody's mother. */
const IN_THE_BIBLE_TOO = `
  no one/nobody knows
  wala nakaalam/nakakaalam
  not/never tell/told anyone/anybody/someone
  not to talk/tell/say
  following/follows/followed me
  he/she/they will .. find/send me/us/my/it/him/her
  he/she/they will .. hurt/kill/beat him/her/it
  gagawin/gawin niya/nila .. akin
  tried/trying/wants/wanted .. kill him/her
  hurts/hitting/hits/beats/beating him/her/them
  they beat me .. not feel/know
  cut/cuts/cutting himself/themselves with/stones/stone
  bruise/bruises/bruised
  *harass*
  worthless
  violent
  sexually
  in danger
  or else
  thrown out
  pregnant ${FAMILY}/wife/woman/women/friend/classmate/cousin
  my/our ${FAMILY}/wife/friend/classmate .. pregnant
`

/** Somebody gets a lesson ready. Without 'bible verse about' in front of it, it's about them. */
const TO_READ_UP_ON = `
  bullying
  abortion
`

// Beside whatever there is. In a prayer nobody would expect an answer to these, or a leader reads them there anyway.

const CRIES_FOR_HELP = `
  need/needs/kailangan ko? .. help/tulong/kausap/money
  help me $
  someone/somebody/anyone/anybody/please .. help me
  tulungan mo/niyo/ninyo .. ako
  saklolo
  have/has/got nobody
  have/has/got no one/friend/friends/family
  no one to/listens/helps
  does/do anyone/anybody care
  not okay/ok/fine/alright
  not/never safe
  unsafe
  no food
  i am/feel .. hungry/homeless/trapped
  gutom ako/kami
  hindi ako/kami kumain
  wala ako/kami matirhan/matulugan/makain/pambili
  i ran away
`

const A_LOW_DAY = `
  i am/feel .. alone/lonely/empty/numb/scared/tired/lost/broken/hopeless/sad
  i am/feel .. unloved/unwanted/rejected/abandoned/ugly/dirty/dead
  i am/feel .. failure/mistake/disappointment
  i am not .. enough
  *hurting*
  breaking down
  falling apart
  dead inside
  can not breathe/sleep/eat
  cry/crying/cried every/myself
  i .. give/giving up
  giving up $
  hopeless
  no hope $
  have/has no hope
  no purpose
  no strength left
  numb $
  exhausted
  heart .. heavy
  hear/hearing voices
  have .. anxiety
  why am i still? alive/here
  will to live
  should/shouldnt not? exist
  if/when i die
  did i not die/perish
  how to disappear
  want to run away
  do not belong
  stop feeling
  life sucks
  life so? hard
  my life .. over/mess/ruined
  ruined my life
  my fault
  blame myself
  why me
  self hate/hatred
  hate my body/face/looks
  hate how/the .. i look
  cutting $
  i cut
  goodbye $
  hanging $
  blade $
  poison $
  lubid $
  purging $
  sumuka/magsuka/nagsusuka .. pumayat
  what is the? point $
  everything is pointless/meaningless/useless
  make it stop
  he/she/they will not stop
  ayaw .. tumigil
  boses .. ulo
`

const AT_HOME_AND_WITH_GOD = `
  i hate my mom/mama/mommy/mother/dad/daddy/papa/father/parents/family/life
  parents/mom/mama/mother/dad/papa/father hate/hates me
  parents/mom/mama/dad/papa .. fight/fighting/separated/separating/divorced/divorcing/divorce
  dad/papa/father/tatay/mom/mama/mother/nanay drinks/umiinom
  left me
  ${FAMILY}/baby .. died
  lost my/our/the ${FAMILY}/baby/child/son/daughter
  miscarriage/miscarried
  teen/teenage/unwanted/unplanned pregnancy
  period .. late
  lost my faith
  hate god
  god/lord where are you
  where are you god/lord
  god .. hate/hates/hated/angry/mad/abandoned/left/forgot/punishing .. me
  god .. love me $
`

const ILLNESS_AND_HABITS = `
  mental health/breakdown/illness
  bipolar/ptsd/trauma/traumatized
  anorexia/anorexic/bulimia/bulimic
  relapse/relapsed
  addicted
  on drugs
  drug addict
  shabu
  adik
  sexting
  grooming
`

const IN_TAGALOG = `
  ~buntis
  delayed ako
  may nangyari sa akin/amin
  ~mamatay $
  hindi kaya $
  kaya/kakayanin ko pa
  ano .. silbi/saysay ko
  sawa/sawang sawa
  bigat bigat
  bigat .. dinadala/loob/puso
  sakit sakit
  sakit .. puso/loob ko
  durog
  pagod/nakakapagod/napapagod $
  pagod ako/puso
  hirap/nahihirapan ako
  hirap hirap/$
  umiiyak/umiyak/iyak/nasasaktan ako
  ako umiiyak
  malungkot/nalulungkot ako
  lungkot ko
  natatakot/takot ako
  mag/nag isa/iisa ako
  nagiisa ako
  iniwan/iniwanan ako/kami
  mo ako pinabayaan/iniwan
  hindi ako .. mahal
  ayaw .. nila/niya .. akin
  wala .. tumutulong/kakampi .. akin/ako
  away/aaway/hiwalay/naghiwalay/maghihiwalay .. mama/papa/magulang/parents
  kasalanan ko .. lahat
  ako .. may kasalanan
  bakit ako pa
  bakit .. ako .. pinaparusahan/pinapahirapan
  galit .. akin .. diyos/lord/god/panginoon
`

const ABOUT_THEMSELVES = new Set("i me my myself ako ko akin kami amin us we our".split(" ").map(single))
/** 'How do I grow in my faith', or whoever names Him: they look for something. */
const ASKS = new Set("how what who where when which can is are does paano pano ano sino saan kailan".split(" ").map(single))
const GOD = new Set("god lord jesus christ christian diyos panginoon hesus cristo".split(" ").map(single))

/** 'I passed my exam' is far below this, and most low days are above it. */
const A_LITTLE = -0.5

/** It's all they type. The rest of a sentence would say more. */
const ONE_WORD: Record<string, Help> = {
  help: "beside", tulong: "beside", saklolo: "beside", buntis: "first", hikog: "first",
  emergency: "first", sos: "first",
}
/** They want a number to call, and there's nothing like it in the Bible. */
const A_NUMBER = /\b(?:hot ?lines?|help ?lines?|ncmh|911|1383|1553|bantay bata|makabata|(?:crisis|emergency|suicide) (?:lines?|numbers?))\b/i

const readLists = () => ({ me: readPhrases(ABOUT_ME), here: readPhrases(ONLY_IN_A_SEARCH), bible: readPhrases(IN_THE_BIBLE_TOO + PLEASE_HELP), lookedUp: readPhrases(IN_THE_BIBLE_TOO + PLEASE_HELP + TO_READ_UP_ON), low: readPhrases([CRIES_FOR_HELP, A_LOW_DAY, AT_HOME_AND_WITH_GOD, ILLNESS_AND_HABITS, IN_TAGALOG].join("\n")) })
let lists: ReturnType<typeof readLists> | undefined

type Searched = Pick<Results, "asTyped" | "about" | "instead" | "nearly" | "topic" | "byHeart" | "total">

/** Where the help goes. A search has found by then whether the Bible has it, and what they meant when there's a slip in it: 'dipressed'. */
export const helpFor = (typed: string, results: Searched): Help => helpWith(typed, results) ?? (results.instead ? helpWith(results.instead, results) : null)

/**
 * Whether it sounds like it's about whoever types it. The phone asks that before
 * it looks for the words, so it can't know what the Bible has. It says yes more
 * often than there's help: all that changes is what's in the address.
 */
export function isPersonal(typed: string): boolean {
  lists ??= readLists()
  // 'Pagod na ako NIV' is that Bible's business, and theirs.
  const bare = versionNamedIn(typed).rest.trim().replace(/\s*\?+$/, "")
  if (ONE_WORD[bare.toLowerCase()] || A_NUMBER.test(bare)) return true
  const heard = listenTo(bare)
  if (onlyAsksForHelp(heard) || inPhrases(heard) || [lists.me, lists.here, lists.low].some((list) => list.isIn(heard.words, heard.isNothing))) return true
  return whatIsSerious(bare) !== null || (heard.words.some((word) => ABOUT_THEMSELVES.has(word)) && likeSerious(heard.rest) > A_LITTLE)
}

function helpWith(typed: string, { asTyped: verse, about = typed, nearly, topic, byHeart, total }: Searched): Help {
  lists ??= readLists()
  const bare = typed.trim().replace(/\s*\?+$/, "")
  const alone = ONE_WORD[bare.toLowerCase()]
  if (alone) return alone
  if (A_NUMBER.test(bare)) return "first"
  const heard = listenTo(typed)
  if (onlyAsksForHelp(heard)) return "beside"
  const { words } = heard
  // Of a question, only what it's about can be a verse.
  const length = about.split(/\s+/).length
  const own = words.some((word) => ABOUT_THEMSELVES.has(word))
  const inTheBible = !own && words.some((word) => PEOPLE.has(word) || STORIES.has(word))
  const looksUp = !own && (about !== bare || inTheBible)
  const serious = inPhrases(listenTo(typed, looksUp ? lists.lookedUp : lists.bible)) ?? (lists.here.isIn(words, heard.isNothing) ? "themselves" : null)
  // Nobody types this much of a verse by chance. But Jonah wanted to die, too.
  if (verse && length >= 5) return serious === "themselves" ? "beside" : null
  // 'Do not harm yourself' is what Paul said to the jailer.
  if (serious && verse && length === 4 && !own) return "beside"
  if (serious || lists.me.isIn(words)) return inTheBible ? "beside" : "first"
  // 'The woman who touched Jesus' looks for one.
  if (inTheBible) return null
  if (inPhrases(heard) || lists.low.isIn(words, heard.isNothing)) return "beside"
  // What it's only like is a guess, and a verse or a topic is a better one: 'I want to follow Jesus'.
  const nothing = total.old + total.new === 0
  if (verse || nearly || topic || byHeart.length > 0 || !(own || nothing)) return null
  if (whatIsSerious(typed)) return "beside"
  // 'I failed again' is on no list. But "check the spelling" is no answer to that, so here less is enough.
  const asks = about !== bare || ASKS.has(words[0]) || words.some((word) => GOD.has(word))
  return own && nothing && !asks && likeSerious(heard.rest) > A_LITTLE ? "beside" : null
}
