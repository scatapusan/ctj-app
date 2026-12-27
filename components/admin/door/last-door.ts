/**
 * Whose door was open last in this browser. With two events on at once, the big
 * screen of the youth's laptop is about the youth's.
 */
const KEY = "ctj-last-door"

export function noteDoor(eventId: string): void {
  try {
    window.localStorage.setItem(KEY, eventId)
  } catch {
    // A browser that keeps nothing. The big screen names the other one, so it's one tap.
  }
}

export function lastDoor(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}
