import type { Lifeline, LifelineRole } from "@/lib/api-types"
import { isUuid } from "@/lib/validate"

export type LifelineValues = Record<string, string | number | boolean | null>

/** Who comes in, or gets another role, and who goes. */
export interface PeopleChanges {
  join: Lifeline["people"]
  leave: string[]
}

const ROLES = new Set<unknown>(["leader", "co_leader", "member"] satisfies LifelineRole[])
const MANY = 200

/**
 * Check and tidy what a leader typed about a Lifeline.
 *
 * For its people only the changes are sent: { join: [{ memberId, role }], leave: [memberId] }.
 * The whole list would undo what another leader did since this one opened it.
 */
export function cleanLifelineInput(
  body: Record<string, unknown>,
  { creating }: { creating: boolean },
): { values: LifelineValues; people: PeopleChanges; problem: string | null } {
  const values: LifelineValues = {}
  const people: PeopleChanges = { join: [], leave: [] }
  const done = (problem: string | null) => ({ values, people, problem })

  if (body.name !== undefined || creating) {
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (!name) return done("Give the Lifeline a name.")
    if (name.length > 80) return done("That name is too long. Keep it under 80 letters.")
    values.name = name
  }
  if (body.day !== undefined) {
    if (body.day !== null && !(Number.isInteger(body.day) && Number(body.day) >= 0 && Number(body.day) <= 6)) return done("Pick the day again.")
    values.day = body.day as number | null
  }
  if (body.startTime !== undefined) {
    const time = typeof body.startTime === "string" ? body.startTime.trim() : ""
    if (time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) return done("Check the time.")
    values.start_time = time || null
  }
  if (body.place !== undefined) {
    const place = typeof body.place === "string" ? body.place.trim() : ""
    if (place.length > 160) return done("That place is too long. Keep it under 160 letters.")
    values.place = place || null
  }
  if (body.studyId !== undefined) {
    if (body.studyId !== null && !isUuid(body.studyId)) return done("Pick the lesson again.")
    values.study_id = body.studyId as string | null
  }
  if (typeof body.active === "boolean") values.is_active = body.active

  const join = (Array.isArray(body.join) ? body.join : []) as Record<string, unknown>[]
  const leave = Array.isArray(body.leave) ? body.leave : []
  const readable = join.every((one) => isUuid(one?.memberId) && ROLES.has(one.role)) && leave.every(isUuid)
  if (!readable || join.length + leave.length > MANY) return done("Couldn't save who's in it. Please try again.")
  // The last word on each person, if someone is there twice.
  people.join = [...new Map(join.map((one) => [one.memberId as string, one.role as LifelineRole]))].map(([memberId, role]) => ({ memberId, role }))
  people.leave = leave
  return done(null)
}
