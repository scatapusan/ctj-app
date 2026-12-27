import type { CarePerson } from "@/lib/api-types"

type Action = NonNullable<CarePerson["latest"]>["action"]

/** Who made a tap, when it's the leader who is looking. Anyone else goes by their first name. */
export const ME = "You"

/** Anyone with the latest tap about them, or null when nobody has done anything yet. */
interface Followed {
  latest: { action: Action } | null
}

const REACHED = new Set<Action>(["messaged", "called", "talked", "replied", "coming", "disciples", "lifeline"])
const SETTLED = new Set<Action>(["not_now", "moved"])
/** What a talk can take the place of. The others say more than that somebody talked with them. */
const OPEN = new Set<Action>(["claimed", "wrong_number", "messaged"] satisfies Action[])

/** Whether "Andrea called" says more than the latest tap does. Both days are in Manila. */
export function talkSaysMore(talkedOn: string, tap: { action: Action; day: string } | null): boolean {
  if (!tap) return true
  return OPEN.has(tap.action) && (talkedOn > tap.day || (talkedOn === tap.day && tap.action !== "messaged"))
}

/** Someone has got through to them. */
export const isReached = ({ latest }: Followed) => latest !== null && REACHED.has(latest.action)
/** Off the list until they come again. */
export const isSettled = ({ latest }: Followed) => latest !== null && SETTLED.has(latest.action)
/** Still needs someone. */
export const isWaiting = (person: Followed) => !isReached(person) && !isSettled(person)
