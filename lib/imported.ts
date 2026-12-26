import { addDays, isDay } from "@/lib/manila"

/**
 * People brought over from the old Bubble app, and their birthdays.
 *
 * The import read each date on a computer in Manila and saved it in UTC, which
 * is the day before. The fellowship named "Feb 22, 2026" was saved as February
 * 21 the same way. So these birthdays are probably all one day early, until
 * the person or an admin says otherwise.
 */

interface Dates {
  created_at: string
  privacy_consent_at: string | null
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Everyone was brought over in March and April 2026. This app opened in June. */
export const APP_OPENED = "2026-06-01"

/**
 * Anyone who signed up in this app agreed to the privacy policy in the same
 * moment their record was made. People who were imported either never have, or
 * did much later, at a retreat. Someone a leader typed in at the door hasn't
 * agreed yet either, so the date matters too.
 */
export function isImported({ created_at, privacy_consent_at }: Dates): boolean {
  if (created_at >= APP_OPENED) return false
  if (!privacy_consent_at) return true
  return new Date(privacy_consent_at).getTime() - new Date(created_at).getTime() > DAY_MS
}

/**
 * Nobody has changed or confirmed their details since. `updated_at` moves only
 * then: recording a seminar or resetting a PIN leaves it alone.
 */
export function isUntouched({ created_at, updated_at }: { created_at: string; updated_at: string }): boolean {
  return created_at === updated_at
}

/**
 * Is this the birthday we have? For someone imported, the day after ours counts
 * too. Without that they'd be told their own birthday is wrong.
 */
export function isTheirBirthday(typed: unknown, member: Dates & { birthdate: string }): boolean {
  if (!isDay(typed)) return false
  const ours = member.birthdate.slice(0, 10)
  return typed === ours || (isImported(member) && typed === addDays(ours, 1))
}

/** Only the places Bubble keeps files. Our server mustn't fetch whatever address a row holds. */
export function isBubbleFile(address: string): boolean {
  try {
    const url = new URL(address)
    if (url.protocol !== "https:") return false
    return url.hostname.endsWith(".bubble.io") || (url.hostname.endsWith(".amazonaws.com") && url.pathname.includes("appforest"))
  } catch {
    return false
  }
}
