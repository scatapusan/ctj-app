// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => router }))

import { FreshDay } from "@/components/public/check-in/fresh-day"

/** A page that was left open, on a phone whose clock may be off. */
const server = (clock: string) => Date.parse(`2026-12-27T${clock}:00+08:00`)
const MINUTE = 60_000
/** Opens a page that the server made at eight, on a phone that is `off` minutes fast. */
function open(off: number, page = <p>the event</p>) {
  vi.setSystemTime(server("08:00") + off * MINUTE)
  return render(
    <>
      <FreshDay day="2026-12-27" now={server("08:00")} until={server("09:00")} />
      {page}
    </>,
  )
}
const pass = (minutes: number) => act(() => vi.advanceTimersByTimeAsync(minutes * MINUTE))

beforeEach(() => {
  vi.useFakeTimers()
  router.refresh.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("asks for a new page at the right moment, however fast or slow the phone is", async () => {
  for (const off of [0, -7, 5, 180]) {
    open(off)
    await pass(59)
    const early = router.refresh.mock.calls.length
    // Its own clock gets a few tries too, for a page that the browser had kept.
    expect(early, `${off}`).toBeLessThanOrEqual(3)
    if (off <= 0) expect(early, `${off}`).toBe(0)
    await pass(1.5)
    expect(router.refresh.mock.calls.length, `${off}`).toBeGreaterThan(early)
    cleanup()
    router.refresh.mockReset()
  }
})

it("asks again until it has worked, because there may be no signal just then", async () => {
  open(5)
  await pass(63)
  const calls = router.refresh.mock.calls.length
  await pass(2)
  expect(router.refresh.mock.calls.length).toBeGreaterThan(calls)
})

it("waits for somebody who is typing, or has a question open", async () => {
  const { container } = open(0, <input defaultValue="elijah.quia" />)
  await pass(70)
  expect(router.refresh).not.toHaveBeenCalled()
  container.querySelector("input")!.value = ""
  await pass(1)
  expect(router.refresh).toHaveBeenCalled()
  cleanup()
  router.refresh.mockReset()
  open(0, <div role="dialog">Who&apos;s coming?</div>)
  await pass(70)
  expect(router.refresh).not.toHaveBeenCalled()
})
