import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { readSent, sentTo } from "@/lib/code-sent"

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T15:00:00Z") }))
afterEach(() => vi.useRealTimers())

const after = (seconds: number, value: string) => {
  vi.setSystemTime(Date.now() + seconds * 1000)
  return readSent(value)
}

it("knows which email a code went to, and how long until another can go", () => {
  const value = sentTo("paolo@example.com")
  expect(readSent(value)).toEqual({ email: "paolo@example.com", wait: 30 })
  expect(after(12, value)).toEqual({ email: "paolo@example.com", wait: 18 })
  expect(after(300, value)).toEqual({ email: "paolo@example.com", wait: 0 })
})

it("isn't confused by a phone whose clock is an hour behind the server's", () => {
  expect(after(-3600, sentTo("paolo@example.com"))).toEqual({ email: "paolo@example.com", wait: 30 })
})

it.each([undefined, "", "paolo@example.com", "1766700000 ", "1766700000 <b>hi</b>", "soon paolo@example.com"])("makes nothing of %j", (value) => {
  expect(readSent(value)).toBeNull()
})
