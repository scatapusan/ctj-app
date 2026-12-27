import type { useConsole } from "@/components/admin/console"
import { keepTap, tapsFor, type Tap } from "@/components/admin/door/on-this-phone"
import { callName } from "@/components/admin/person-line"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { AttendanceState, ConsoleEvent, DoorMark, DoorPerson, DoorRefresh, DoorResponse } from "@/lib/api-types"
import { arrivalStamp, clockTime, manilaDay } from "@/lib/manila"
import { noSignal } from "@/lib/signal"

/**
 * One event's door list on this phone.
 *
 * It keeps two things apart: what the server last said, and what this leader
 * has tapped that the server hasn't confirmed. The screen shows the second laid
 * over the first. So a refresh can't wipe out a tap that is still on its way,
 * and a tap that is refused goes back by itself.
 *
 * On weak signal an answer can get lost after the server has done what was
 * asked. So "no answer" never means "it didn't happen". A mark is sent again
 * with the same time, and an undo looks at the list first.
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
  /** How many undos the server doesn't know about yet. */
  undosWaiting: number
  /** People this leader tapped who turned out to be in already. */
  already: ReadonlySet<string>
  canSaveHeadcount: boolean
  /** Why the last load or refresh failed. */
  error: string | null
  /** When the list last agreed with the server. */
  freshAt: string | null
  /** Why something this leader did didn't stick. */
  problem: string | null
  /** Something two leaders did to the same person, that this one should know about. */
  note: string | null
  noSignal: boolean
}

const NOTHING: DoorState = {
  event: null,
  people: null,
  marks: new Map(),
  waiting: new Set(),
  undosWaiting: 0,
  already: new Set(),
  canSaveHeadcount: true,
  error: null,
  freshAt: null,
  problem: null,
  note: null,
  noSignal: false,
}

/** The big screen gets a list of its own, with no more in it than it shows. */
const forTheScreen = () => (typeof window !== "undefined" && window.location.pathname === "/admin/live" ? "&screen=1" : "")

const NOT_HERE: Mark = { state: "none", attendanceId: null, attendedAt: null }
const RETRY_MS = 5_000

/** The server keeps a tap's time to the millisecond. A second apart is already another leader's. */
const sameTap = (a: string | null | undefined, b: string) => Boolean(a) && Date.parse(a!) === Date.parse(b)

interface Want extends Tap {
  /** Sent, and nothing came back. It may have got through all the same. */
  waiting?: boolean
}

interface MarkReply {
  already: boolean
  attendanceId: string
  attendedAt: string
}

type Call = ReturnType<typeof useConsole>["call"]
export type DoorStore = ReturnType<typeof createDoor>

const doors = new WeakMap<Call, Map<string, DoorStore>>()

/**
 * The store for one event. There is only ever one while a leader is signed in,
 * so the door on screen and whatever sends the leftovers behind the other pages
 * can't both be working on the same tap.
 */
export function doorFor(eventId: string, call: Call): DoorStore {
  let known = doors.get(call)
  if (!known) doors.set(call, (known = new Map()))
  let door = known.get(eventId)
  if (!door) known.set(eventId, (door = createDoor(eventId, call)))
  return door
}

function createDoor(eventId: string, call: Call) {
  let state = NOTHING
  let saved = new Map<string, Mark>()
  const wants = new Map<string, Want>()
  const sending = new Set<string>()
  /** The exact time the server gave this leader's own marks, so Undo only undoes those. */
  const mine = new Map<string, string>()
  /** People this leader tapped who were in already, with when they tapped. */
  const already = new Map<string, string>()
  /** Of those, the ones marked again after another leader undid them. Once each, or two phones could go on correcting each other. */
  const markedAgain = new Set<string>()
  /** People this leader took back: the time of the mark that was undone, and when that was. */
  const takenBack = new Map<string, { mark: string; at: string }>()
  /** People tapped in again after an undo that got no answer, with the time of the tap. That undo may still be on its way. */
  const undoOnItsWay = new Map<string, string>()
  /** People a full load was already tried for, so an odd row can't cause a reload every time. */
  const lookedFor = new Set<string>()
  // Counts what happens here, in order. An answer that was asked for before a change knows nothing about it.
  let clock = 0
  const changedAt = new Map<string, number>()
  /** Where the newest list we have, and the newest word on the event, stand in that order. */
  let listAsOf = 0
  let eventAsOf = 0
  /** How far this phone's clock is behind the server's. One set three hours slow used to put people in three hours early. */
  let behind = 0
  let loadedOn: string | null = null
  let loading: Promise<void> | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let active = false
  const listeners = new Set<() => void>()

  const now = () => new Date(Date.now() + behind)

  function publish(patch: Partial<DoorState> = {}) {
    const marks = new Map(saved)
    const waiting = new Set<string>()
    let undosWaiting = 0
    for (const [memberId, want] of wants) {
      const before = saved.get(memberId) ?? NOT_HERE
      marks.set(
        memberId,
        want.here
          ? { state: "attended", attendanceId: before.attendanceId, attendedAt: want.at }
          : { ...before, state: before.attendanceId && state.event?.mode === "retreat" ? "registered" : "none", attendedAt: null },
      )
      if (want.waiting && want.here) waiting.add(memberId)
      else if (want.waiting) undosWaiting++
    }
    state = { ...state, ...patch, marks, waiting, undosWaiting, already: new Set(already.keys()) }
    listeners.forEach((listener) => listener())
  }

  /** What this leader wants for someone until the server has confirmed it: on screen, and on the phone. */
  function setWant(memberId: string, want: Want | null) {
    if (want) wants.set(memberId, want)
    else wants.delete(memberId)
    keepTap(eventId, memberId, want)
  }

  function save(memberId: string, mark: Mark) {
    saved.set(memberId, mark)
    changedAt.set(memberId, ++clock)
  }

  const nameOf = (memberId: string) => {
    const person = state.people?.find((one) => one.memberId === memberId)
    return person ? callName(person) : "Someone"
  }
  const namesOf = (people: [string, unknown][]) => new Intl.ListFormat("en").format(people.map(([memberId]) => nameOf(memberId)))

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
    publish()
  }

  async function sendMark(memberId: string, want: Want) {
    try {
      const reply = await call<MarkReply>("/api/admin/checkin", { method: "POST", body: { eventId, memberId, tappedAt: want.at } })
      save(memberId, { state: "attended", attendanceId: reply.attendanceId, attendedAt: reply.attendedAt })
      const undone = wants.get(memberId)?.here === false
      // In already, but at the time of this very tap: it got through before, and only the answer was lost.
      if (!reply.already || (want.waiting && sameTap(reply.attendedAt, want.at))) {
        mine.set(memberId, reply.attendedAt)
        setWant(memberId, undone ? { here: false, at: reply.attendedAt } : null)
        publish({ noSignal: false })
        return
      }
      setWant(memberId, null)
      if (!undone) already.set(memberId, want.at)
      // Not ours to take back, although Undo was tapped while this was on its way.
      publish({ noSignal: false, ...(undone && { problem: keptWords(memberId, reply.attendedAt) }) })
    } catch (error) {
      if (!isRefusal(error)) return tryLater(memberId, error)
      // No is the answer to this tap only. If they've been tapped again since, that one gets its own.
      const next = wants.get(memberId)
      if (next === want || !next?.here) setWant(memberId, null)
      publish(next === want ? { problem: `${nameOf(memberId)} wasn't checked in. ${messageOf(error)}` } : {})
    }
  }

  async function sendUndo(memberId: string, want: Want) {
    try {
      // The mark may have got through although nobody heard, or been made again under another id. Only the list can tell.
      if (want.waiting || !sameTap(saved.get(memberId)?.attendedAt, want.at)) await loadMarks()
      const mark = saved.get(memberId)
      const theirs = mark?.attendedAt && !sameTap(mark.attendedAt, want.at) ? mark.attendedAt : null
      if (mark?.attendanceId && mark.attendedAt && !theirs) {
        const params = new URLSearchParams({ attendanceId: mark.attendanceId, attendedAt: mark.attendedAt })
        const reply = await call<{ state: AttendanceState }>(`/api/admin/checkin?${params}`, { method: "DELETE" })
        save(memberId, { state: reply.state, attendanceId: reply.state === "none" ? null : mark.attendanceId, attendedAt: null })
      }
      mine.delete(memberId)
      undoOnItsWay.delete(memberId)
      // Unless they've been tapped in again since. Then nobody is taken back.
      if (wants.get(memberId) === want) {
        setWant(memberId, null)
        if (!theirs) takenBack.set(memberId, { mark: want.at, at: now().toISOString() })
      }
      publish(theirs ? { problem: keptWords(memberId, theirs) } : {})
    } catch (error) {
      if (!isRefusal(error)) return tryLater(memberId, error)
      if (wants.get(memberId) === want) setWant(memberId, null)
      publish({ problem: `${nameOf(memberId)} is still checked in. ${messageOf(error)}` })
      void refresh()
    }
  }

  const keptWords = (memberId: string, at: string) =>
    `${nameOf(memberId)} was already in at ${clockTime(at)}, so that check-in was kept.`

  /** No answer. Whatever is wanted by now waits, at the back of the queue: one that can't get through mustn't hold up the rest. */
  function tryLater(memberId: string, error: unknown) {
    const want = wants.get(memberId)!
    want.waiting = true
    wants.delete(memberId)
    wants.set(memberId, want)
    publish({ noSignal: isOffline(error) })
    if (active && !retry) retry = setTimeout(() => void sendWaiting(), RETRY_MS)
  }

  /** Send what's waiting, and what a page that was closed left on this phone. */
  async function sendWaiting() {
    clearTimeout(retry)
    retry = undefined
    // With the door closed, only what's on the phone counts: another tab may have sent some of it.
    if (!active) [...wants.keys()].filter((memberId) => !sending.has(memberId)).forEach((memberId) => wants.delete(memberId))
    for (const [memberId, tap] of tapsFor(eventId)) {
      if (!wants.has(memberId)) wants.set(memberId, { ...tap, waiting: true })
    }
    publish()
    // One at a time: if the first can't get through, the rest won't either.
    for (const [memberId, want] of [...wants]) {
      if (!want.waiting || sending.has(memberId)) continue
      await push(memberId)
      if (wants.get(memberId)?.waiting) return
    }
  }

  /** Take in an answer. `asked` is where the question stands in the order of things here. */
  function takeIn(asked: number, reply: { now: string }, rows: [string, Mark][], { event, ...rest }: Partial<DoorState>) {
    behind = Date.parse(reply.now) - Date.now()
    const patch: Partial<DoorState> = { ...rest, error: null, noSignal: false, freshAt: now().toISOString() }
    if (event && asked > eventAsOf) {
      eventAsOf = asked
      patch.event = event
    }
    if (asked > listAsOf) {
      listAsOf = asked
      const next = new Map(rows)
      for (const [memberId, at] of changedAt) {
        const ours = saved.get(memberId)
        if (at > asked && ours) next.set(memberId, ours)
      }
      saved = next
      settleWaiting(asked)
      patch.note = standByTaps() ?? otherTaps() ?? state.note
    }
    publish(patch)
  }

  /** When they came in, if the server says they have. */
  const inSince = (memberId: string) => saved.get(memberId)?.attendedAt ?? null

  /**
   * Someone waiting to be sent is in by now: the tap did get through, or somebody
   * else got there first. A list asked for before the tap can't say that. All it
   * has about them is this phone's own older copy.
   */
  function settleWaiting(asked: number) {
    for (const [memberId, want] of [...wants]) {
      const since = inSince(memberId)
      if (!want.here || sending.has(memberId) || !since || changedAt.get(memberId)! > asked) continue
      if (sameTap(since, want.at)) mine.set(memberId, since)
      else already.set(memberId, want.at)
      setWant(memberId, null)
    }
  }

  /** Two leaders tapped the same person, and the one whose tap counted has taken it back. The other one was real, so it's sent again. */
  function standByTaps(): string | null {
    // The same for this leader's own undo, when it gets there after they've changed their mind.
    for (const [memberId, at] of [...undoOnItsWay].filter(([memberId]) => !inSince(memberId) && !wants.has(memberId))) {
      undoOnItsWay.delete(memberId)
      setWant(memberId, { here: true, at })
      void push(memberId)
    }
    const gone = [...already].filter(([memberId]) => !inSince(memberId) && !markedAgain.has(memberId))
    for (const [memberId, at] of gone) {
      already.delete(memberId)
      markedAgain.add(memberId)
      setWant(memberId, { here: true, at })
      void push(memberId)
    }
    return gone.length > 0 ? `Another leader took ${namesOf(gone)} off the list. You tapped them in too, so they're still on it.` : null
  }

  /** The same from the other side. Without a word it looks as if Undo didn't work. */
  function otherTaps(): string | null {
    const back = [...takenBack].filter(([memberId]) => inSince(memberId))
    back.forEach(([memberId]) => takenBack.delete(memberId))
    // This leader's own mark, still being saved when they undid it. It's taken back now that it's there.
    const late = back.filter(([memberId, { mark }]) => sameTap(inSince(memberId), mark))
    for (const [memberId, { mark }] of late) {
      setWant(memberId, { here: false, at: mark })
      void push(memberId)
    }
    const before = back.filter((one) => !late.includes(one) && Date.parse(inSince(one[0])!) < Date.parse(one[1].at))
    return before.length > 0 ? `${namesOf(before)} stayed on the list. Another leader tapped them in too.` : null
  }

  async function loadList() {
    const asked = ++clock
    const reply = await call<DoorResponse>(`/api/admin/checkin?eventId=${eventId}${forTheScreen()}`)
    // Closed while this was on its way.
    if (listeners.size === 0) return
    loadedOn = manilaDay(reply.now)
    takeIn(
      asked,
      reply,
      reply.people.map(({ memberId, state, attendanceId, attendedAt }) => [memberId, { state, attendanceId, attendedAt }]),
      { event: reply.event, people: [...reply.people].sort(byCallName), canSaveHeadcount: reply.canSaveHeadcount },
    )
  }

  async function loadMarks(): Promise<DoorMark[]> {
    const asked = ++clock
    const { marks, headcount, doorClosedAt, doorClosedBy, now } = await call<DoorRefresh>(`/api/admin/checkin?eventId=${eventId}&light=1`)
    takeIn(
      asked,
      { now },
      marks.map(({ memberId, state, attendanceId, attendedAt }) => [memberId, { state, attendanceId, attendedAt }]),
      { event: state.event && { ...state.event, headcount, doorClosedAt, doorClosedBy } },
    )
    return marks
  }

  /** The whole list the first time, on a new day, or when asked. After that only who is in, unless that has somebody new in it. */
  async function load(full: boolean) {
    const { people } = state
    if (full || !people || loadedOn !== manilaDay(now())) return loadList()
    const marks = await loadMarks()
    const known = new Set(people.map((person) => person.memberId))
    const strangers = marks.filter(({ memberId }) => !known.has(memberId) && !lookedFor.has(memberId))
    if (strangers.length === 0) return
    await loadList()
    strangers.forEach(({ memberId }) => lookedFor.add(memberId))
  }

  function refresh({ full = false } = {}): Promise<void> {
    if (loading && !full) return loading
    const work: Promise<void> = load(full)
      .catch((error) => {
        if (loading === work) publish({ error: messageOf(error) })
      })
      .finally(() => {
        if (loading === work) loading = null
      })
    loading = work
    return work
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** The door is on screen, and tries again every few seconds while something is waiting. */
    open() {
      active = true
      void sendWaiting()
    },
    /** What's waiting stays. The list doesn't: next time it's loaded afresh, and stands as it is. Without signal it can't be, so then it's kept. */
    close() {
      active = false
      clearTimeout(retry)
      retry = undefined
      already.clear()
      takenBack.clear()
      undoOnItsWay.clear()
      publish(noSignal() ? {} : { event: null, people: null, error: null })
    },
    sendWaiting,
    refresh,

    /** They're here. On screen at once, sent behind it. */
    mark(memberId: string) {
      if (state.marks.get(memberId)?.state === "attended") return
      const { event } = state
      const at = event ? arrivalStamp(event.day, event.startTime, now()) : now().toISOString()
      // Undone a moment ago, and the server hasn't said it knows. Then it's that first tap again, time and all.
      const undone = wants.get(memberId)
      setWant(memberId, { at, ...undone, here: true })
      if (undone) undoOnItsWay.set(memberId, undone.at)
      changedAt.set(memberId, ++clock)
      mine.delete(memberId)
      already.delete(memberId)
      markedAgain.delete(memberId)
      takenBack.delete(memberId)
      publish()
      void push(memberId)
    },

    /**
     * They're not. `shown` undoes the mark on screen, whoever made it. Without
     * it, only the one this leader just made.
     */
    undo(memberId: string, shown?: string | null) {
      const at = shown ?? mine.get(memberId) ?? state.marks.get(memberId)?.attendedAt
      if (!at) return
      setWant(memberId, { ...wants.get(memberId), here: false, at })
      changedAt.set(memberId, ++clock)
      already.delete(memberId)
      undoOnItsWay.delete(memberId)
      publish()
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

    setEvent(event: ConsoleEvent) {
      eventAsOf = ++clock
      publish({ event })
    },
    clearProblem: () => publish({ problem: null }),
    clearNote: () => publish({ note: null }),
  }
}

const isOffline = (error: unknown) => error instanceof ApiFailure && error.offline

/**
 * The server looked at it and said no: trying again won't help. A sign-in that
 * has run out, or a server having a bad minute, isn't that; those taps wait.
 */
const isRefusal = (error: unknown) => error instanceof ApiFailure && [400, 404, 409].includes(error.status)

export function byCallName(a: DoorPerson, b: DoorPerson): number {
  return callName(a).localeCompare(callName(b), "en") || a.lastName.localeCompare(b.lastName, "en")
}
