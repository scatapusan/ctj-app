import type { FollowUpAction } from "@/lib/api-types"

/** Who made a tap, when it's the leader who is looking. Anyone else goes by their first name. */
export const ME = "You"

/** Anyone with the latest tap about them, or null when nobody has done anything yet. */
interface Followed {
  latest: { action: FollowUpAction } | null
}

const REACHED = new Set<FollowUpAction>(["messaged", "replied", "coming", "disciples", "lifeline"])
const SETTLED = new Set<FollowUpAction>(["not_now", "moved"])

/** Someone has got through to them. */
export const isReached = ({ latest }: Followed) => latest !== null && REACHED.has(latest.action)
/** Off the list until they come again. */
export const isSettled = ({ latest }: Followed) => latest !== null && SETTLED.has(latest.action)
/** Still needs someone. */
export const isWaiting = (person: Followed) => !isReached(person) && !isSettled(person)
