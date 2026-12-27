// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => vi.fn(async () => ({})))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { sendAsMuchAsAnyone, withoutName } from "@/components/public/pray/on-this-phone"

/** What the log of a host would have: when a phone sent something, from the moment it opened Pray. */
let opened: number
const times: number[] = []
let stop = () => {}
const MINUTE = 60_000

beforeEach(() => {
  vi.useFakeTimers()
  opened = Date.now()
  times.length = 0
  api.mockImplementation(async () => {
    times.push(Date.now() - opened)
    return {}
  })
  stop = sendAsMuchAsAnyone()
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})

it("a phone that only looks sends something every minute or two, for as long as somebody might be writing", async () => {
  await vi.advanceTimersByTimeAsync(20 * MINUTE)
  const gaps = times.map((time, i) => time - (times[i - 1] ?? 0))
  expect(Math.max(...gaps)).toBeLessThanOrEqual(140_000)
  expect(times.length).toBeGreaterThan(8)
  // And no more than that: some of them have little data left.
  expect(times.length).toBeLessThan(46)
  const before = times.length
  await vi.advanceTimersByTimeAsync(30 * MINUTE)
  expect(times.length - before).toBeLessThanOrEqual(2)
})

it("what somebody writes takes the place of the next one, however long it took", async () => {
  await vi.advanceTimersByTimeAsync(6 * MINUTE)
  // The one that was planned doesn't come on top of it.
  await vi.advanceTimersByTimeAsync(26_000)
  times.length = 0
  await withoutName("write", { words: "It took me six minutes" })
  await vi.advanceTimersByTimeAsync(39_000)
  expect(times.length).toBeLessThanOrEqual(2)
  await vi.advanceTimersByTimeAsync(101_000)
  expect(times.length).toBeGreaterThan(1)
})

it("nothing more is sent once they've left the page", async () => {
  await vi.advanceTimersByTimeAsync(3 * MINUTE)
  stop()
  times.length = 0
  await vi.advanceTimersByTimeAsync(30 * MINUTE)
  expect(times).toEqual([])
})
