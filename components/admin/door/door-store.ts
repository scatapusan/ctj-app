import type { useConsole } from "@/components/admin/console"
import { callName } from "@/components/admin/person-line"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { AttendanceState, ConsoleEvent, DoorMark, DoorPerson, DoorResponse } from "@/lib/api-types"
import { arrivalStamp, clockTime } from "@/lib/manila"

/**
 * One event's door list on this phone.
 *
 * It keeps two things apart: what the server last said, and what this leader
 * has tapped that the server hasn't confirmed. The screen shows the second laid
 * over the first. So a refresh can't wipe out a tap that is still on its way,
 * and a tap that is refused goes back by itself.
 *
 * It lives outside React because taps outlast the screen: a mark that is being
 * sent has to finish, and be remembered, after the leader has moved on.
 */

export interface Mark {
  state: AttendanceState
  attendanceId: string | null
  attendedAt: string | null
}

export interface DoorState {
  event: ConsoleEvent | null
  /** Null until the first load. Who they are; whether they're here is in `marks`. */
  people: DoorPerson[] | null
  marks: ReadonlyMap<string, Mark>
  /** Marked here, and still only on this phone. */
  waiting: ReadonlySet<string>
  /** People this leader tapped who turned out to be in already. */
  already: ReadonlySet<string>
  canSaveHeadcount: boolean
  /** Why the last load or refresh failed. */
  error: string | null
  /** When the list last agreed with the server. */
  freshAt: string | null
  /** Why something this leader did didn't stick. */
  problem: string | null
  noSignal: boolean
}

export const NOTHING: DoorState = {
  event: null,
  people: null,
  marks: new Map(),
  waiting: new Set(),
  already: new Set(),
  canSaveHeadcount: true,
  error: null,
  freshAt: null,
  problem: null,
  noSignal: false,
}

const NOT_HERE: Mark = { state: "none", attendanceId: null, attendedAt: null }
const RETRY_MS = 5_000

interface Want {
  here: boolean
  /** Here: when they were tapped in. Not here: which mark is being undone. */
  at: string | null
  waiting?: boolean
}

interface MarkReply {
  already: boolean
  attendanceId: string
  attendedAt: string
}

/** Ids and times only, never names: this stays on the phone after the leader signs out. */
const KEY = "ctj-door-"

/** Who was tapped in, and when. */
function readWaiting(eventId: string): [string, string | null][] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY + eventId) ?? "{}")
    return Object.entries(saved as object).map(([id, at]) => [id, typeof at === "string" ? at : null])
  } catch {
    return []
  }
}

function writeWaiting(eventId: string, marks: [string, string | null][]) {
  try {
    if (marks.length > 0) window.localStorage.setItem(KEY + eventId, JSON.stringify(Object.fromEntries(marks)))
    else window.localStorage.removeItem(KEY + eventId)
  } catch {
    // Storage is full or blocked. Marks still go out while the page is open.
  }
}

/** Other events with marks left on this phone, from a page that was closed too soon. */
export function leftoverEvents(eventId: string): string[] {
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(KEY) && key !== KEY + eventId)
      .map((key) => key.slice(KEY.length))
  } catch {
    return []
  }
}

export type DoorStore = ReturnType<typeof createDoor>

export function createDoor(eventId: string, call: ReturnType<typeof useConsole>["call"]) {
  let state = NOTHING
  let saved = new Map<string, Mark>()
  const wants = new Map<string, Want>()
  const sending = new Set<string>()
  /** The exact time the server gave this leader's own marks, so Undo only undoes those. */
  const mine = new Map<string, string>()
  /** People a full load was already tried for, so an odd row can't cause a reload every time. */
  const lookedFor = new Set<string>()
  // Counts local changes. A refresh asked for before a change knows nothing about it.
  let clock = 0
  const changedAt = new Map<string, number>()
  let loading: Promise<void> | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let active = false
  const listeners = new Set<() => void>()

  function publish(patch: Partial<DoorState> = {}) {
    const marks = new Map(saved)
    const waiting = new Set<string>()
    for (const [memberId, want] of wants) {
      const before = saved.get(memberId) ?? NOT_HERE
      marks.set(
        memberId,
        want.here
          ? { state: "attended", attendanceId: before.attendanceId, attendedAt: want.at }
          : { ...before, state: before.attendanceId && state.event?.mode === "retreat" ? "registered" : "none", attendedAt: null },
      )
      if (want.here && want.waiting) waiting.add(memberId)
    }
    state = { ...state, ...patch, marks, waiting }
    listeners.forEach((listener) => listener())
  }

  function remember() {
    writeWaiting(eventId, [...wants].filter(([, want]) => want.here).map(([memberId, want]) => [memberId, want.at]))
  }

  function save(memberId: string, mark: Mark) {
    saved.set(memberId, mark)
    changedAt.set(memberId, ++clock)
  }

  const nameOf = (memberId: string) => {
    const person = state.people?.find((one) => one.memberId === memberId)
    return person ? callName(person) : "Someone"
  }

  function without(set: ReadonlySet<string>, memberId: string) {
    return new Set([...set].filter((id) => id !== memberId))
  }

  /** Send one person's latest tap, and any that came after it. One request per person at a time. */
  async function push(memberId: string) {
    if (sending.has(memberId)) return
    sending.add(memberId)
    let want = wants.get(memberId)
    while (want) {
      if (want.here) await sendMark(memberId, want)
      else await sendUndo(memberId, want)
      const next = wants.get(memberId)
      want = next?.waiting ? undefined : next
    }
    sending.delete(memberId)
    remember()
    publish()
  }

  async function sendMark(memberId: string, want: Want) {
    try {
      const reply = await call<MarkReply>("/api/admin/checkin", { method: "POST", body: { eventId, memberId, tappedAt: want.at } })
      save(memberId, { state: "attended", attendanceId: reply.attendanceId, attendedAt: reply.attendedAt })
      const now = wants.get(memberId)
      if (reply.already) {
        // Not ours to take back, even if Undo was tapped while this was on its way.
        wants.delete(memberId)
        mine.delete(memberId)
        const kept = now?.here === false
        publish({
          noSignal: false,
          already: new Set([...state.already, memberId]),
          ...(kept && { problem: `${nameOf(memberId)} was already in at ${clockTime(reply.attendedAt)}, so that check-in was kept.` }),
        })
        return
      }
      mine.set(memberId, reply.attendedAt)
      if (now === want) wants.delete(memberId)
      publish({ noSignal: false })
    } catch (error) {
      const now = wants.get(memberId)
      if (!isRefusal(error)) {
        if (now === want) want.waiting = true
        else wants.delete(memberId)
        publish({ noSignal: isOffline(error) })
        retrySoon()
        return
      }
      wants.delete(memberId)
      publish({ problem: `${nameOf(memberId)} wasn't checked in. ${messageOf(error)}` })
    }
  }

  async function sendUndo(memberId: string, want: Want) {
    const mark = saved.get(memberId)
    if (!mark?.attendanceId || mark.state !== "attended") {
      wants.delete(memberId)
      return
    }
    const seen = want.at ?? mine.get(memberId) ?? mark.attendedAt ?? ""
    try {
      const params = new URLSearchParams({ attendanceId: mark.attendanceId, attendedAt: seen })
      const reply = await call<{ state: AttendanceState }>(`/api/admin/checkin?${params}`, { method: "DELETE" })
      save(memberId, { state: reply.state, attendanceId: reply.state === "none" ? null : mark.attendanceId, attendedAt: null })
      mine.delete(memberId)
      if (wants.get(memberId) === want) wants.delete(memberId)
    } catch (error) {
      if (wants.get(memberId) === want) wants.delete(memberId)
      publish({ problem: `${nameOf(memberId)} is still checked in. ${messageOf(error)}` })
      if (isRefusal(error)) void refresh()
    }
  }

  /** One at a time: if the first can't get through, the rest won't either. */
  async function retryAll() {
    clearTimeout(retry)
    retry = undefined
    for (const [memberId, want] of [...wants]) {
      if (!want.waiting || sending.has(memberId)) continue
      await push(memberId)
      if (wants.get(memberId)?.waiting) return
    }
  }

  function retrySoon() {
    if (!active || retry) return
    retry = setTimeout(() => void retryAll(), RETRY_MS)
  }

  function merge(rows: Iterable<[string, Mark]>, asked: number) {
    const next = new Map(rows)
    for (const [memberId, at] of changedAt) {
      if (at <= asked) continue
      const ours = saved.get(memberId)
      if (ours) next.set(memberId, ours)
    }
    saved = next
    // Another leader, or they themselves, got there first.
    for (const [memberId, want] of wants) {
      if (want.here && !sending.has(memberId) && next.get(memberId)?.state === "attended") wants.delete(memberId)
    }
    remember()
  }

  async function loadList() {
    const asked = clock
    const reply = await call<DoorResponse>(`/api/admin/checkin?eventId=${eventId}`)
    merge(
      reply.people.map(({ memberId, state, attendanceId, attendedAt }) => [memberId, { state, attendanceId, attendedAt }]),
      asked,
    )
    const people = [...reply.people].sort(byCallName)
    publish({ event: reply.event, people, canSaveHeadcount: reply.canSaveHeadcount, ...fresh() })
  }

  async function loadMarks() {
    const asked = clock
    const { marks } = await call<{ marks: DoorMark[] }>(`/api/admin/checkin?eventId=${eventId}&light=1`)
    merge(
      marks.map(({ memberId, state, attendanceId, attendedAt }) => [memberId, { state, attendanceId, attendedAt }]),
      asked,
    )
    publish(fresh())
    const known = new Set(state.people?.map((person) => person.memberId))
    const strangers = marks.filter(({ memberId }) => !known.has(memberId) && !lookedFor.has(memberId))
    if (strangers.length === 0) return
    await loadList()
    strangers.forEach(({ memberId }) => lookedFor.add(memberId))
  }

  const fresh = () => ({ error: null, noSignal: false, freshAt: new Date().toISOString() })

  /** The whole list the first time (or when asked), then only who is in. */
  function refresh({ full = false } = {}): Promise<void> {
    if (loading) return full ? loading.then(() => refresh({ full })) : loading
    const work = full || !state.people ? loadList() : loadMarks()
    loading = work
      .catch((error) => publish({ error: messageOf(error) }))
      .finally(() => {
        loading = null
      })
    return loading
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** Pick up marks left on this phone by a page that was closed, or ran out of signal. */
    async resume() {
      active = true
      for (const [memberId, at] of readWaiting(eventId)) {
        if (!wants.has(memberId)) wants.set(memberId, { here: true, at, waiting: true })
      }
      if (wants.size > 0) publish()
      await retryAll()
    },
    pause() {
      active = false
      clearTimeout(retry)
      retry = undefined
    },
    retryNow: retryAll,
    refresh,

    /** They're here. On screen at once, sent behind it. */
    mark(memberId: string) {
      const now = state.marks.get(memberId)
      if (now?.state === "attended") return
      const at = state.event ? arrivalStamp(state.event.day, state.event.startTime) : null
      wants.set(memberId, { here: true, at })
      changedAt.set(memberId, ++clock)
      remember()
      publish({ already: without(state.already, memberId) })
      void push(memberId)
    },

    /**
     * They're not. `shown` undoes the mark on screen, whoever made it. Without
     * it, only the one this leader just made.
     */
    undo(memberId: string, shown?: string | null) {
      const want = wants.get(memberId)
      changedAt.set(memberId, ++clock)
      if (want?.here && !sending.has(memberId)) wants.delete(memberId)
      else wants.set(memberId, { here: false, at: shown ?? null })
      remember()
      publish({ already: without(state.already, memberId) })
      void push(memberId)
    },

    /** Someone just added at the door. The next full load fills in the rest. */
    add(person: DoorPerson) {
      const { memberId, state: here, attendanceId, attendedAt } = person
      save(memberId, { state: here, attendanceId, attendedAt })
      if (attendedAt) mine.set(memberId, attendedAt)
      const others = state.people?.filter((one) => one.memberId !== memberId)
      // With no list loaded yet, one name must not pass for the whole of it.
      publish(others && { people: [...others, person].sort(byCallName) })
      void refresh({ full: true })
    },

    setEvent: (event: ConsoleEvent) => publish({ event }),
    clearProblem: () => publish({ problem: null }),
  }
}

const isOffline = (error: unknown) => error instanceof ApiFailure && error.offline

/**
 * The server looked at it and said no: trying again won't help. A sign-in that
 * has run out, or a server having a bad minute, isn't that; those marks wait.
 */
const isRefusal = (error: unknown) => error instanceof ApiFailure && [400, 404, 409].includes(error.status)

export function byCallName(a: DoorPerson, b: DoorPerson): number {
  return callName(a).localeCompare(callName(b), "en") || a.lastName.localeCompare(b.lastName, "en")
}
