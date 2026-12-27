import { END, single, SMALL } from "@/lib/plain-words"
import { Phrases } from "@/lib/phrases"
import { inPhrases, telling, whatIsSerious } from "@/lib/sounds-serious"

/**
 * Somebody types what hurts into the first box they see, and that may be the
 * Bible's. A search would say "check the spelling" to "how to die painlessly".
 *
 * A prayer is always about somebody's own life. A search mostly isn't: "harassed
 * and helpless" is Matthew 9. So words that are in the Bible too have the help
 * beside the verses, and only what nobody looks for has it in their place.
 */
export type Help = "first" | "beside" | null

const read = (list: string) => new Phrases(single(list).replace(/\$/g, END), SMALL)

/** Said about themselves it's no verse, though its words are. */
const ABOUT_ME = `
  i am/feel/felt .. worthless/bruised/harassed
  i am/feel .. in danger
  *harass* me/ako
  told/tells/said/says me/us .. not to tell/say
`

/** In a prayer these say a lot. Here they're John 8:12, Matthew 24:36 and Isaiah 42:3. */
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
  bruise/bruises/bruised
  *harass*
  worthless
  violent
  sexually
  in danger
  or else
  thrown out
`

/** Nobody would write these in a prayer to be answered, or a leader reads them there anyway. */
const FEELING_LOW = `
  i .. give/giving up
  giving up $
  i hate my mom/mama/mommy/mother/dad/daddy/papa/father/parents/family/life
  parents/mom/mama/mother/dad/papa/father hate/hates me
  parents .. fight/fighting
  i am .. failure/mistake
  i am not .. enough
  i am/feel .. alone/lonely/empty/numb/scared/tired/lost/broken/hopeless
  hopeless
  no hope $
  have/has no hope
  god .. hate/hates me
  god .. love me $
  numb $
  cutting $
  i cut
  relapse/relapsed
  teen/teenage pregnancy
  ~buntis
  pagod ako
  hirap hirap ako
  iniwan/iniwanan ako
  mag/nag isa/iisa ako
  nagiisa ako
  malungkot ako
  lungkot ko
  galit .. akin .. diyos/lord/god/panginoon
  natatakot/takot ako
  goodbye $
`

/** What happened to them can be looked up. */
const PEOPLE = new Set(
  "adam eve cain abel noah abraham abram sarah sarai hagar isaac jacob esau rachel leah dinah joseph tamar moses pharaoh rahab jephthah samson delilah ruth hannah samuel eli saul david jonathan bathsheba uriah amnon absalom solomon elijah elisha jezebel ahab job jeremiah daniel jonah mary elizabeth herod john judas peter paul stephen christ jesus israel hudas maria pedro pablo hesus"
    .split(" ")
    .map(single),
)
const ABOUT_THEMSELVES = new Set("i me my myself ako ko akin kami amin us we our".split(" ").map(single))

let lists: { me: Phrases; bible: Phrases; low: Phrases } | undefined

/**
 * Where the help goes. `verse` is whether the Bible has it word for word, and
 * `length` how many words it is.
 */
export function helpFor(typed: string, { verse, length }: { verse: boolean; length: number }): Help {
  lists ??= { me: read(ABOUT_ME), bible: read(IN_THE_BIBLE_TOO), low: read(FEELING_LOW) }
  const words = telling(typed)
  const serious = inPhrases(lists.bible.takenOutOf(words))
  const own = words.some((word) => ABOUT_THEMSELVES.has(word))
  // Nobody types this much of a verse by chance. But Jonah wanted to die, too.
  if (verse && length >= 5) return serious === "themselves" ? "beside" : null
  // 'Do not harm yourself' is what Paul said to the jailer.
  if (serious && verse && length === 4 && !own) return "beside"
  if (serious || lists.me.isIn(words)) return !own && words.some((word) => PEOPLE.has(word)) ? "beside" : "first"
  if (inPhrases(words)) return "beside"
  if (verse && length >= 3) return null
  return lists.low.isIn(words) || (own && whatIsSerious(typed)) ? "beside" : null
}
