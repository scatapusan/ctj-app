// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { doorFor, type DoorStore } from "@/components/admin/door/door-store"
import { ApiFailure, type ApiOptions } from "@/lib/api-client"
import { addDays } from "@/lib/manila"
import { anEvent, aPerson, FakeDoor, today } from "../helpers/fake-door"

/**
 * What a leader means has to end up on the list, whatever the signal does to
 * the requests on the way, and whoever else is tapping at the same time.
 */

const EVENT = "11111111-1111-4111-8111-111111111111"
let server: FakeDoor

/** What the signal does to one request: it arrives, it never gets there, only the answer is lost, or it hangs until let go. */
type Signal = "fine" | "nothing gets through" | "the answer gets lost"

/** A leader's phone with the door open. */
async function aPhone({ open = true } = {}) {
  const sent: string[] = []
  let signal: Signal = "fine"
  let hold: Promise<void> | null = null
  const call = async (url: string, { method = "GET", body }: ApiOptions = {}) => {
    sent.push(method)
    const held = hold
    if (held) await held
    if (signal === "nothing gets through") throw new ApiFailure("No signal. Check your connection and try again.", 0)
    const { status, json } = server.answer(method, url, body as never)
    if (signal === "the answer gets lost") throw new ApiFailure("No signal. Check your connection and try again.", 0)
    if (status !== 200) throw new ApiFailure((json as { error: string }).error, status)
    return json
  }
  const door = doorFor(EVENT, call as Parameters<typeof doorFor>[1])
  door.subscribe(() => {})
  if (open) {
    await door.refresh()
    door.open()
    await settle()
  }
  return {
    door,
    sent,
    set signal(next: Signal) {
      signal = next
    },
    /** Whatever `start` asks for waits until the returned function is called. Later requests don't. */
    hold(start: () => void) {
      let release = () => {}
      hold = new Promise((resolve) => (release = resolve))
      start()
      hold = null
      return release
    },
    /** Requests from here on don't go anywhere until the returned function is called. */
    holdRequests() {
      let release = () => {}
      hold = new Promise((resolve) => (release = resolve))
      return () => {
        hold = null
        release()
      }
    },
  }
}

const settle = () => vi.advanceTimersByTimeAsync(10)
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000)
const isHere = (door: DoorStore, memberId: string) => door.get().marks.get(memberId)?.state === "attended"
const onPhone = () => JSON.parse(window.localStorage.getItem(`ctj-door-${EVENT}`) ?? "{}")

beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  server = new FakeDoor(anEvent(EVENT, "Christmas Fellowship"), [
    aPerson("aly", "Alyssa", "Concepcion", { nickname: "Aly" }),
    aPerson("bibi", "Bianca", "Soriano", { nickname: "Bibi" }),
    aPerson("migz", "Miguel", "Ramos", { nickname: "Migz" }),
  ])
})
afterEach(() => vi.useRealTimers())

describe("when the answer to a mark gets lost", () => {
  it("takes them out again if that mark is undone", async () => {
    const paolo = await aPhone()
    paolo.signal = "the answer gets lost"
    paolo.door.mark("aly")
    await settle()
    expect(server.rows.has("aly")).toBe(true)
    expect(paolo.door.get().waiting.has("aly")).toBe(true)

    paolo.signal = "fine"
    paolo.door.undo("aly")
    await settle()
    expect(server.rows.has("aly")).toBe(false)
    await seconds(30)
    expect(isHere(paolo.door, "aly")).toBe(false)
    expect(paolo.door.get().problem).toBeNull()
    expect(onPhone()).toEqual({})
  })

  it("keeps an undo made without signal, even if the page is closed", async () => {
    const paolo = await aPhone()
    paolo.signal = "the answer gets lost"
    paolo.door.mark("aly")
    await settle()
    paolo.signal = "nothing gets through"
    paolo.door.undo("aly")
    await seconds(20)
    expect(server.rows.has("aly")).toBe(true)
    expect(paolo.door.get()).toMatchObject({ undosWaiting: 1, noSignal: true, problem: null })
    expect(isHere(paolo.door, "aly")).toBe(false)
    paolo.door.close()

    const nextTime = await aPhone()
    expect(server.rows.has("aly")).toBe(false)
    expect(nextTime.door.get().undosWaiting).toBe(0)
    expect(onPhone()).toEqual({})
  })

  it("knows its own mark when it's sent again", async () => {
    const paolo = await aPhone()
    paolo.signal = "the answer gets lost"
    paolo.door.mark("aly")
    await settle()
    paolo.signal = "fine"
    await seconds(6)
    expect(isHere(paolo.door, "aly")).toBe(true)
    // Not "Aly was already in", which would leave the leader without an Undo.
    expect(paolo.door.get().already.size).toBe(0)
    paolo.door.undo("aly")
    await settle()
    expect(server.rows.has("aly")).toBe(false)
  })

  it("leaves another leader's mark alone, and says so, however soon after it was", async () => {
    const paolo = await aPhone()
    paolo.signal = "nothing gets through"
    paolo.door.mark("aly")
    await seconds(1)
    server.putIn("aly") // Bea, for real
    paolo.signal = "fine"
    paolo.door.undo("aly")
    await settle()
    expect(server.rows.has("aly")).toBe(true)
    expect(paolo.door.get().problem).toMatch(/^Aly was already in at .+, so that check-in was kept\.$/)
    expect(isHere(paolo.door, "aly")).toBe(true)
  })
})

describe("a door that was closed without signal", () => {
  it("still has its list when the leader goes back to it, and loads it afresh when there is signal", async () => {
    const paolo = await aPhone()
    const online = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false)
    paolo.door.close()
    expect(paolo.door.get().people).toHaveLength(server.people.length)
    online.mockReturnValue(true)
    paolo.door.close()
    expect(paolo.door.get().people).toBeNull()
    online.mockRestore()
  })
})

describe("a slip, put right on weak signal", () => {
  const nobodyBlamed = (door: DoorStore) => {
    expect(door.get().note).toBeNull()
    expect(door.get().problem).toBeNull()
  }

  it("isn't settled by a list that was asked for before it", async () => {
    const paolo = await aPhone()
    paolo.door.mark("aly")
    await settle()
    const letGo = paolo.hold(() => void paolo.door.refresh())
    paolo.signal = "the answer gets lost"
    paolo.door.undo("aly")
    await settle()
    paolo.door.mark("aly")
    await settle()
    server.rows.delete("aly") // that tap never got there
    paolo.signal = "fine"
    letGo()
    await seconds(20)
    expect(server.rows.has("aly")).toBe(true)
    expect(isHere(paolo.door, "aly")).toBe(true)
    nobodyBlamed(paolo.door)
  })

  it("takes them off for good, though two answers got lost on the way", async () => {
    const paolo = await aPhone()
    paolo.door.mark("aly")
    await settle()
    paolo.signal = "the answer gets lost"
    paolo.door.undo("aly")
    await settle()
    paolo.door.mark("aly")
    await settle()
    paolo.signal = "fine"
    paolo.door.undo("aly")
    await seconds(20)
    expect(server.rows.has("aly")).toBe(false)
    expect(isHere(paolo.door, "aly")).toBe(false)
    nobodyBlamed(paolo.door)
  })

  it("doesn't blame another leader when there isn't one", async () => {
    const paolo = await aPhone()
    paolo.door.mark("aly")
    await settle()
    const letGo = paolo.hold(() => paolo.door.undo("aly"))
    paolo.door.mark("aly")
    letGo()
    await settle()
    await paolo.door.refresh()
    expect(server.rows.has("aly")).toBe(true)
    nobodyBlamed(paolo.door)
  })

  it("takes back a mark that the server was still saving when it was undone", async () => {
    const paolo = await aPhone()
    paolo.signal = "nothing gets through"
    paolo.door.mark("aly")
    await settle()
    const tapped = paolo.door.get().marks.get("aly")!.attendedAt!
    paolo.signal = "fine"
    paolo.door.undo("aly")
    await settle()
    server.putIn("aly", tapped)
    await paolo.door.refresh()
    await settle()
    expect(server.rows.has("aly")).toBe(false)
    nobodyBlamed(paolo.door)
  })

  it("isn't undone by the undo, when that gets there last", async () => {
    const paolo = await aPhone()
    paolo.door.mark("aly")
    await settle()
    paolo.signal = "nothing gets through"
    paolo.door.undo("aly")
    await settle()
    paolo.signal = "fine"
    paolo.door.mark("aly")
    await settle()
    server.rows.delete("aly")
    await paolo.door.refresh()
    await settle()
    expect(server.rows.has("aly")).toBe(true)
    nobodyBlamed(paolo.door)
  })
})

describe("a request that fails", () => {
  it("doesn't take a newer tap with it", async () => {
    const paolo = await aPhone()
    const letGo = paolo.holdRequests()
    paolo.door.mark("aly")
    paolo.door.undo("aly")
    paolo.door.mark("aly")
    paolo.signal = "nothing gets through"
    letGo()
    await settle()
    expect(isHere(paolo.door, "aly")).toBe(true)
    expect(paolo.door.get().waiting.has("aly")).toBe(true)
    expect(onPhone()).toEqual({ aly: expect.any(String) })

    paolo.signal = "fine"
    await seconds(6)
    expect(server.rows.has("aly")).toBe(true)
    expect(onPhone()).toEqual({})
  })

  it("doesn't hold up everybody behind it", async () => {
    const paolo = await aPhone()
    paolo.signal = "nothing gets through"
    for (const memberId of ["aly", "bibi", "migz"]) paolo.door.mark(memberId)
    await settle()
    paolo.signal = "fine"
    const answer = server.answer.bind(server)
    vi.spyOn(server, "answer").mockImplementation((method, url, body) =>
      body?.memberId === "aly" ? { status: 500, json: { error: "Couldn't save that. Please try again." } } : answer(method, url, body),
    )
    await seconds(30)
    expect([...server.rows.keys()].sort()).toEqual(["bibi", "migz"])
    expect([...paolo.door.get().waiting]).toEqual(["aly"])
  })

  it("isn't tried again once the server has said no", async () => {
    const paolo = await aPhone()
    vi.spyOn(server, "answer").mockReturnValueOnce({ status: 404, json: { error: "That person is no longer on file." } })
    paolo.door.mark("aly")
    await seconds(20)
    expect(isHere(paolo.door, "aly")).toBe(false)
    expect(paolo.door.get().problem).toBe("Aly wasn't checked in. That person is no longer on file.")
    expect(paolo.sent.filter((method) => method === "POST")).toHaveLength(1)
  })
})

describe("two leaders and the same person", () => {
  /** Paolo's thumb lands one row off. Aly is standing in front of Bea. */
  async function bothTapAly() {
    const paolo = await aPhone()
    const bea = await aPhone()
    paolo.door.mark("aly")
    await seconds(1)
    bea.door.mark("aly")
    await settle()
    expect(bea.door.get().already.has("aly")).toBe(true)
    return { paolo, bea }
  }

  it("keeps the one who's really there when the other takes back a slip, and tells them both", async () => {
    const { paolo, bea } = await bothTapAly()
    const beasTap = Date.now()
    await seconds(1)
    paolo.door.undo("aly")
    await settle()
    expect(server.rows.has("aly")).toBe(false)

    await bea.door.refresh()
    await settle()
    expect(Math.abs(Date.parse(server.rows.get("aly")!.at) - beasTap)).toBeLessThan(100)
    expect(isHere(bea.door, "aly")).toBe(true)
    expect(bea.door.get().note).toBe("Another leader took Aly off the list. You tapped them in too, so they're still on it.")

    await paolo.door.refresh()
    expect(paolo.door.get().note).toBe("Aly stayed on the list. Another leader tapped them in too.")
  })

  it("does that once each, so whoever insists gets their way", async () => {
    const miguel = await aPhone()
    const { paolo, bea } = await bothTapAly()
    miguel.door.mark("aly")
    await settle()
    paolo.door.undo("aly")
    await settle()
    // Both find out at the same moment. Bea's tap gets there first, so Miguel's finds Aly in already, once more.
    await Promise.all([bea.door.refresh(), miguel.door.refresh()])
    await settle()
    expect(miguel.door.get().already.has("aly")).toBe(true)

    await paolo.door.refresh()
    paolo.door.undo("aly", server.rows.get("aly")!.at)
    await settle()
    await Promise.all([bea.door.refresh(), miguel.door.refresh()])
    await seconds(30)
    expect(server.rows.has("aly")).toBe(false)
  })

  it("forgets about it once the door is closed: taking someone off the list elsewhere is final", async () => {
    const { bea } = await bothTapAly()
    bea.door.close()
    server.rows.delete("aly")
    bea.door.open()
    await bea.door.refresh({ full: true })
    await seconds(10)
    expect(server.rows.has("aly")).toBe(false)
  })

  it("doesn't bring back someone this leader took out themselves", async () => {
    const { bea } = await bothTapAly()
    bea.door.undo("aly", server.rows.get("aly")!.at)
    await settle()
    await bea.door.refresh()
    await seconds(10)
    expect(server.rows.has("aly")).toBe(false)
    expect(bea.door.get().note).toBeNull()
  })

  it("says nothing when somebody taken out by mistake arrives later on", async () => {
    const paolo = await aPhone()
    paolo.door.mark("aly")
    await settle()
    paolo.door.undo("aly")
    await seconds(60)
    server.putIn("aly")
    await paolo.door.refresh()
    expect(isHere(paolo.door, "aly")).toBe(true)
    expect(paolo.door.get().note).toBeNull()
  })
})

describe("a phone set to the wrong time", () => {
  it("marks people at the right one, on screen and on the list", async () => {
    server.ahead = 3 * 60 * 60_000
    const paolo = await aPhone()
    const letGo = paolo.holdRequests()
    paolo.door.mark("aly")
    const onScreen = paolo.door.get().marks.get("aly")!.attendedAt!
    expect(Math.abs(Date.parse(onScreen) - Date.parse(server.now()))).toBeLessThan(1000)
    letGo()
    await settle()
    expect(server.rows.get("aly")!.at).toBe(onScreen)
  })
})

describe("the event itself", () => {
  const closed = { headcount: 7, doorClosedAt: "2026-12-25T12:30:00.000Z", doorClosedBy: "Paolo" }

  it("is closed here as soon as another leader has closed it", async () => {
    const bea = await aPhone()
    expect(bea.door.get().event).toMatchObject({ doorClosedAt: null })
    server.event = { ...server.event, ...closed }
    await bea.door.refresh()
    expect(bea.door.get().event).toMatchObject({ name: "Christmas Fellowship", ...closed })
  })

  it("isn't opened again by an answer that was asked for before it was closed", async () => {
    const paolo = await aPhone()
    const before = server.answer("GET", `/api/admin/checkin?eventId=${EVENT}&light=1`, null)
    const letGo = paolo.holdRequests()
    const refreshed = paolo.door.refresh()
    paolo.door.setEvent({ ...server.event, ...closed })
    vi.spyOn(server, "answer").mockReturnValueOnce(before)
    letGo()
    await refreshed
    expect(paolo.door.get().event).toMatchObject(closed)
  })

  it("is loaded again on a new day, so the list can say that it isn't today's any more", async () => {
    const paolo = await aPhone()
    await paolo.door.refresh()
    expect(paolo.door.get().event!.phase).toBe("today")
    server.event = { ...server.event, phase: "past" }
    vi.setSystemTime(new Date(`${addDays(today, 30)}T10:00:00+08:00`))
    await paolo.door.refresh()
    expect(paolo.door.get().event!.phase).toBe("past")
  })
})
