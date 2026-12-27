import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { timeSince } from "@/lib/time-since"

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-31T21:00:00+08:00") }))
afterEach(() => void vi.useRealTimers())

const HOUR = 60 * 60_000

it("is how long ago something was, and forever once somebody has put the clock back", () => {
  const at = Date.now()
  vi.advanceTimersByTime(5 * 60_000)
  expect(timeSince(at)).toBe(5 * 60_000)
  // The phone was an hour fast, and is put right.
  vi.setSystemTime(at - HOUR)
  expect(timeSince(at)).toBe(Infinity)
  // Every phone corrects its own by a second now and then.
  vi.setSystemTime(at - 1500)
  expect(timeSince(at)).toBe(0)
})
