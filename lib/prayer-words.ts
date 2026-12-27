/**
 * What may be in a prayer. Both sides use this: the phone before it sends, and
 * the server because not everything comes from our own page.
 */

export const MOST_LETTERS = 600
/** Whoever tells only the leaders what's going on shouldn't have to make it shorter. */
export const MOST_LETTERS_TO_LEADERS = 2000

/** As it's kept: nothing around it, no letters that can't be seen, and never two empty lines in a row. */
export const tidy = (words: string) =>
  words
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}|(?:@|\bat\b|\(at\)) ?(?:gmail|yahoo|hotmail|outlook|icloud)\b/i
/** Only endings that nobody types by leaving out the space after a period. */
const LINK = /https?:|www\.|\b[\w-]+\.(?:com|net|org|ph|info|io|gg|ly|xyz)\b|\b(?:m|t|fb|wa)\.me\b|\b[\w-]+\.[a-z]{2,}\/\w/i
const APPS = "ig|insta|instagram|fb|facebook|messenger|tiktok|discord|telegram|viber|snap|snapchat|whatsapp"
/** '@kyla', 'ig: kyla', 'my ig is kyla_15' and 'add me on fb'. 'My fb is hacked' is something to pray for, and so is 'exam @ school'. */
const USERNAME = new RegExp(
  `(?:^|[^\\w@])@[a-z_]\\w|@ \\w+ (?:on|in|sa) (?:${APPS})\\b|\\b(?:${APPS})(?: ko| po| account| name)* ?(?:[:=] ?\\w|(?:is|ay) \\w*(?:[\\d_#]|\\.\\w))|\\b(?:add|message|pm|dm|chat) me (?:on|in|sa) (?:${APPS})\\b`,
  "i",
)

/** '12-28-2026' and 'SY 2025-2026' have as many digits as a phone number. */
const DATES = /\b\d{1,2}[-. ]\d{1,2}[-. ](?:19|20)\d\d\b|\b(?:19|20)\d\d[-. ]\d{1,2}[-. ]\d{1,2}\b|\b(?:19|20)\d\d[ –-]+(?:19|20)\d\d\b/g
/** 8123 4567, 8-123-4567 and 123-4567. */
const LANDLINE = /^(?:\d{4}|\d[ .-]\d{3})[ .-]?\d{4}$|^\d{3}[ .-]\d{4}$/

/** A cellphone number, whatever is between the digits to get it past us. */
const CELLPHONE = /(?:^|[^\d])(?:63|0)?9\d{9}(?!\d)/
const withoutGaps = (words: string) => words.replace(/(\d)[^\p{L}\d]{1,3}(?=\d)/gu, "$1")

/** Grades and blood pressures, one after the other: '85 90 92 88 91'. Nobody writes a phone number like that. */
const withoutRows = (words: string) =>
  words.replace(/\d+(?:[ ,/]+\d+){2,}/g, (row) => {
    const numbers = row.split(/\D+/)
    const alike = numbers.every((one) => one.length === numbers[0].length && !one.startsWith("0"))
    return alike && (numbers[0].length === 2 || numbers[0].length === 3) ? " " : row
  })

/** Digits as such are fine: Grade 10, Dec 28, John 3:16, 5,000 pesos. */
function hasPhoneNumber(typed: string): boolean {
  const words = withoutRows(typed.replace(DATES, " "))
  if (CELLPHONE.test(withoutGaps(words))) return true
  const runs = words.match(/[+(]?\d(?:[ ().–-]*\d){6,}/g) ?? []
  return runs.some((run) => {
    const { length } = run.replace(/\D/g, "")
    return length >= 10 || (length === 9 && /^[+(]?0/.test(run)) || LANDLINE.test(run)
  })
}

const LEAVE_OUT = "Nobody can reach you through this page, and that keeps you safe. If you want someone to talk to, go to one of our leaders."

export const letters = (n: number) => (n === 1 ? "1 letter" : `${n} letters`)

/** Wide digits and the letter that holds emoji together look like nothing, or like the usual ones. */
const plain = (typed: string) => typed.normalize("NFKC").replace(/\u200d/g, "")

/** Whether they wrote how someone can reach them. */
export function saysHowToReachThem(typed: string): boolean {
  const words = plain(typed)
  return EMAIL.test(words) || USERNAME.test(words) || hasPhoneNumber(words)
}

/**
 * What keeps these words (already tidied) from being sent, and what to do about
 * it. Null when nothing does. `toLeaders` is for what only the leaders will see.
 * If a child in danger leaves a number there, that's the only way anyone can get
 * to them, and nobody else ever reads it. That goes for whatever they write: we
 * don't always hear that it's serious, and whoever isn't heard is told to take
 * the number out.
 */
export function problemWith(typed: string, { toLeaders = false } = {}): string | null {
  if (!typed) return "Write something first. One sentence is enough."
  const most = toLeaders ? MOST_LETTERS_TO_LEADERS : MOST_LETTERS
  if (typed.length > most) return `That's more than we can keep. Please make it ${letters(typed.length - most)} shorter.`
  if (toLeaders) return null
  const words = plain(typed)
  if (EMAIL.test(words)) return `Please take out the email address. ${LEAVE_OUT}`
  if (LINK.test(words)) return "Please take out the link. We leave links out here, so nobody ends up on a page they shouldn't."
  if (USERNAME.test(words)) return `Please take out the name with the @. ${LEAVE_OUT}`
  if (hasPhoneNumber(words)) return `Please take out the phone number. ${LEAVE_OUT}`
  return null
}
