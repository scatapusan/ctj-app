/**
 * Philippine mobile numbers, however they were typed: 0917 123 4567,
 * +63 917-123-4567, 9171234567, "09171234567 (nanay)".
 */

/** The ten digits from the 9, or null if there isn't a mobile number in there. */
export function mobileKey(text: string | null | undefined): string | null {
  const digits = (text ?? "").replace(/\D/g, "")
  const match = digits.match(/^(?:0063|63|0)?(9\d{9})/)
  return match ? match[1] : null
}

export function sameMobile(a: string | null | undefined, b: string | null | undefined): boolean {
  const key = mobileKey(a)
  return key !== null && key === mobileKey(b)
}

/** '0917 123 4567'. Anything that isn't a mobile number comes back as it was typed. */
export function formatMobile(text: string | null | undefined): string {
  const key = mobileKey(text)
  if (!key) return (text ?? "").trim()
  return `0${key.slice(0, 3)} ${key.slice(3, 6)} ${key.slice(6)}`
}

/** For tel: and sms: links. Null when there is nothing to dial. */
export function dialable(text: string | null | undefined): string | null {
  const key = mobileKey(text)
  if (key) return `+63${key}`
  const digits = (text ?? "").replace(/[^\d+]/g, "")
  return digits.length >= 7 ? digits : null
}
