import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { api, ApiFailure } from "@/lib/api-client"

const reach = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers()
  reach.mockReset()
  vi.stubGlobal("fetch", reach)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** What it came to, once every wait inside is over. */
async function outcome(asked: Promise<unknown>) {
  const settled = asked.catch((error: unknown) => error)
  await vi.runAllTimersAsync()
  return settled
}

describe("when nothing comes back", () => {
  const nothing = new TypeError("Failed to fetch")

  it.each(["POST", "PUT", "PATCH", "DELETE"] as const)("a %s isn't sent again by itself: it may have got through", async (method) => {
    reach.mockRejectedValue(nothing)
    const failure = (await outcome(api("/api/admin/checkin", { method, body: { memberId: "aly" } }))) as ApiFailure
    expect(reach).toHaveBeenCalledTimes(1)
    expect(failure).toBeInstanceOf(ApiFailure)
    expect(failure).toMatchObject({ offline: true, message: "No signal. Check your connection and try again." })
  })

  it("reading is tried once more", async () => {
    reach.mockRejectedValueOnce(nothing).mockResolvedValueOnce(Response.json({ marks: [] }))
    expect(await outcome(api("/api/admin/checkin"))).toEqual({ marks: [] })
    expect(reach).toHaveBeenCalledTimes(2)
  })
})

it("passes on what the server said, once", async () => {
  reach.mockResolvedValue(Response.json({ error: "That person is no longer on file.", code: "GONE" }, { status: 404 }))
  expect(await outcome(api("/api/admin/checkin"))).toMatchObject({ status: 404, code: "GONE", message: "That person is no longer on file.", offline: false })
  expect(reach).toHaveBeenCalledTimes(1)
})
