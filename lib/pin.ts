/**
 * The rules for a PIN, shared by the browser and the server.
 *
 * '1234' is what the database fills in when someone registers without choosing
 * a PIN. Most members never changed it, and it opened their whole profile —
 * address, birthday, parents' names — to anyone who knew their email. So it is
 * no longer a PIN at all: it means "not set yet", and it opens nothing.
 */

export const UNSET_PIN = "1234"

export const PIN_MIN = 4
export const PIN_MAX = 8

export function isPinShape(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4,8}$/.test(pin)
}

/** Too easy to guess: one repeated digit, or a straight run up or down. */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true
  const steps = [...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i]))
  return steps.every((step) => step === 1) || steps.every((step) => step === -1)
}

/** What's wrong with a new PIN, in words for the person choosing it. Null when it's fine. */
export function newPinProblem(pin: unknown): string | null {
  if (!isPinShape(pin)) return `Your PIN needs ${PIN_MIN} to ${PIN_MAX} digits.`
  if (isWeakPin(pin)) return "That one's too easy to guess. Try a mix, not 1234 or 0000."
  return null
}
