import type { ConsoleEvent, DoorPerson } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"

export const today = manilaDay()

export const anEvent = (id: string, name: string, more: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  id, name, description: null, day: today, startTime: "15:00:00", location: null, mode: "checkin", visible: true,
  phase: "today", attended: 0, registered: 0, headcount: null, doorClosedAt: null, doorClosedBy: null, complete: false, studyId: null, passage: null,
  ...more,
})

export const aPerson = (memberId: string, firstName: string, lastName: string, more: Partial<DoorPerson> = {}): DoorPerson => ({
  memberId, firstName, lastName, attendanceId: null, nickname: null, photoUrl: null, group: "youth", core: false, isNew: false,
  state: "none", attendedAt: null, lastSeen: null, recent: true, birthday: false, retreat: null,
  ...more,
})

export interface Answer {
  status: number
  json: unknown
}
const ok = (json: object): Answer => ({ status: 200, json })

/**
 * The door's part of the server, in memory. Like the real one it keeps the time
 * a phone sends, says so when somebody is in already, and only undoes the very
 * mark it's asked to.
 */
export class FakeDoor {
  /** Who is in: the row's id, and since when. */
  rows = new Map<string, { id: string; at: string }>()
  canSaveHeadcount = true
  /** Milliseconds between this server's clock and the phone's. */
  ahead = 0
  private made = 0

  constructor(
    public event: ConsoleEvent,
    public people: DoorPerson[],
  ) {}

  now = () => new Date(Date.now() + this.ahead).toISOString()

  /** They're in, by somebody else's hand. */
  putIn(memberId: string, at = this.now()) {
    this.rows.set(memberId, { id: `row-${++this.made}`, at })
  }

  answer(method: string, url: string, body: Record<string, unknown> | null): Answer {
    const query = new URL(url, "http://door.test").searchParams
    if (method === "GET") {
      const { headcount, doorClosedAt, doorClosedBy } = this.event
      const now = this.now()
      if (query.get("light")) {
        const marks = [...this.rows].map(([memberId, { id, at }]) => ({ memberId, attendanceId: id, state: "attended", attendedAt: at }))
        return ok({ marks, headcount, doorClosedAt, doorClosedBy, now })
      }
      const people = this.people.map((person) => {
        const row = this.rows.get(person.memberId)
        return { ...person, state: row ? "attended" : "none", attendanceId: row?.id ?? null, attendedAt: row?.at ?? null }
      })
      return ok({ event: this.event, people, canSaveHeadcount: this.canSaveHeadcount, now })
    }
    if (method === "POST") {
      const memberId = body!.memberId as string
      const already = this.rows.has(memberId)
      if (!already) this.putIn(memberId, body!.tappedAt as string)
      const { id, at } = this.rows.get(memberId)!
      return ok({ ok: true, already, attendanceId: id, attendedAt: at })
    }
    const found = [...this.rows].find(([, row]) => row.id === query.get("attendanceId"))
    if (found && found[1].at !== query.get("attendedAt")) {
      return { status: 409, json: { error: "Another leader marked them after you did, so their mark was kept." } }
    }
    if (found) this.rows.delete(found[0])
    return ok({ ok: true, state: "none" })
  }
}
