/**
 * Philippine mobile numbers, however they were typed: 0917 123 4567,
 * +63 917-123-4567, 9171234567, "09171234567 (nanay)".
 */

/** A number with whatever people put between its digits. A slash or a word ends it. */
const RUN = /\+?\d[\d\s().\-–]*/g

/**
 * Ten digits from the 9, and then nothing, or a second whole number. One digit
 * too many used to be cut off, which turned a typo into a stranger's number.
 */
const MOBILE = /^(?:0063|63)?0?(9\d{9})(?=$|(?:0063|63)?0?9\d{9}$)/

const digitsOf = (text: string) => text.replace(/\D/g, "")
const runsIn = (text: string | null | undefined) => (text ?? "").match(RUN) ?? []

/** Every mobile number in there, as the ten digits from the 9. A parent may leave two. */
export function mobileKeys(text: string | null | undefined): string[] {
  return runsIn(text).flatMap((run) => {
    const found: string[] = []
    let digits = digitsOf(run)
    for (let match = digits.match(MOBILE); match; match = digits.match(MOBILE)) {
      found.push(match[1])
      digits = digits.slice(match[0].length)
    }
    return found
  })
}

/**
 * Every number in there that someone could be found by: a mobile as its ten
 * digits, and any other, from abroad or a house phone, as '~' and what was typed.
 */
export function numberKeys(text: string | null | undefined): string[] {
  return runsIn(text).flatMap((run) => {
    const mobiles = mobileKeys(run)
    const digits = digitsOf(run)
    return mobiles.length > 0 ? mobiles : digits.length >= 7 && digits.length <= 15 ? [`~${digits}`] : []
  })
}

/** Whether two lists have a number in common. "8942 1234" and "(02) 8942 1234" are one house phone. */
export function shareNumber(a: string[], b: string[]): boolean {
  return a.some((one) =>
    b.some((other) => one === other || (one[0] === "~" && other[0] === "~" && (one.endsWith(other.slice(1)) || other.endsWith(one.slice(1))))),
  )
}

/** The first of them, or null if there isn't a mobile number in there. */
export const mobileKey = (text: string | null | undefined): string | null => mobileKeys(text)[0] ?? null

export function sameMobile(a: string | null | undefined, b: string | null | undefined): boolean {
  const key = mobileKey(a)
  return key !== null && key === mobileKey(b)
}

/**
 * '0917 123 4567'. Anything with more to it comes back as it was typed: a second
 * number, or "(nanay)", is something whoever reads it needs to see.
 */
export function formatMobile(text: string | null | undefined): string {
  const typed = (text ?? "").trim()
  const key = mobileKey(typed)
  const onlyThat = key !== null && !/[^\d\s().\-–+]/.test(typed) && /^(?:0063|63)?0?\d{10}$/.test(digitsOf(typed))
  return onlyThat ? `0${key.slice(0, 3)} ${key.slice(3, 6)} ${key.slice(6)}` : typed
}

/** For tel: and sms: links. Null when there is nothing to dial. */
export function dialable(text: string | null | undefined): string | null {
  const key = mobileKey(text)
  if (key) return `+63${key}`
  const other = runsIn(text).find((run) => digitsOf(run).length >= 7)
  return other ? other.replace(/[^\d+]/g, "") : null
}

/**
 * What to tell someone about a number they typed. Null when it can be called,
 * and for an empty box. A digit missing from a parent's number is only noticed
 * on the day somebody needs it, so it's caught here instead.
 *
 * `cellphoneOnly` is for people's own numbers, which is how we find them again.
 */
export function numberProblem(text: string | null | undefined, { cellphoneOnly = false } = {}): string | null {
  const typed = (text ?? "").trim()
  if (!typed || mobileKey(typed)) return null
  const run = runsIn(typed)[0] ?? ""
  const digits = digitsOf(run)
  const cellphone = /^(?:0063|63)?0?9/.test(digits)
  // From abroad: people come home for Christmas.
  if (run.startsWith("+") && !digits.startsWith("63") && digits.length >= 8 && digits.length <= 15) return null
  // A house phone, for a parent.
  if (!cellphoneOnly && !cellphone && digits.length >= 7 && digits.length <= 11) return null
  if (/^09/.test(digits) && digits.length !== 11) {
    return `That has ${digits.length} digits. A cellphone number has 11, like 0917 123 4567.`
  }
  return "Check the number. It should look like 0917 123 4567."
}
