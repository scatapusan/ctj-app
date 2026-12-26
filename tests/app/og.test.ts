import { beforeEach, describe, expect, it, vi } from "vitest"

const getPublicEvent = vi.hoisted(() => vi.fn())
vi.mock("@/lib/public-events", () => ({ getPublicEvent }))

import { GET } from "@/app/og/route"

const draw = async (query: string) => {
  const response = await GET(new Request(`http://localhost/og${query}`))
  return { response, bytes: Buffer.from(await response.arrayBuffer()) }
}

/** Width and height, read from a PNG's header. */
const sizeOf = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)]

describe("the picture a shared link shows", () => {
  beforeEach(() => getPublicEvent.mockReset())

  it("draws the event", async () => {
    getPublicEvent.mockResolvedValue({
      id: "e1",
      name: "Peñafrancia Youth & Young Adults Summer Retreat 2027: Rooted",
      day: "2027-04-09",
      startTime: null,
      location: null,
      mode: "retreat",
      window: "upcoming",
    })
    const { response, bytes } = await draw("?event=e1")
    expect(response.headers.get("content-type")).toBe("image/png")
    expect(sizeOf(bytes)).toEqual([1200, 630])
  })

  it("still draws something for an event that's gone, instead of a broken picture", async () => {
    getPublicEvent.mockResolvedValue(null)
    const { bytes } = await draw("?event=nope")
    expect(sizeOf(bytes)).toEqual([1200, 630])
  })

  it("isn't kept for an hour when it was only made because the database didn't answer", async () => {
    getPublicEvent.mockResolvedValue(undefined)
    expect((await draw("?event=e1")).response.headers.get("cache-control")).toBe("no-store")
    getPublicEvent.mockResolvedValue(null)
    expect((await draw("?event=e1")).response.headers.get("cache-control")).toMatch(/max-age=3600/)
  })
})
