import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PHOTO_EXPORT_TTL_SECONDS, PHOTO_URL_TTL_SECONDS, signPhoto, signPhotos } from "@/lib/photos"

/** Storage that makes a new link every time it's asked, as Supabase does. */
let asked: { paths: string[]; seconds: number }[]
const storage = {
  createSignedUrl: async (path: string, seconds: number) => {
    asked.push({ paths: [path], seconds })
    return { data: { signedUrl: `https://x.test/${path}?made=${asked.length}` }, error: null }
  },
  createSignedUrls: async (paths: string[], seconds: number) => {
    asked.push({ paths, seconds })
    return { data: paths.map((path) => ({ path, signedUrl: `https://x.test/${path}?made=${asked.length}` })), error: null }
  },
}
const supabase = { storage: { from: () => storage } } as never
const MINUTE = 60_000

beforeEach(() => {
  asked = []
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe("links to photos", () => {
  it("stay the same for half an hour, so a phone doesn't download everyone again", async () => {
    const first = await signPhotos(supabase, ["ana.jpg", "ben.jpg"])
    vi.advanceTimersByTime(29 * MINUTE)
    expect(await signPhotos(supabase, ["ana.jpg", "ben.jpg"])).toEqual(first)
    // One person's page uses the link their row in the list had.
    expect(await signPhoto(supabase, "ana.jpg")).toBe(first.get("ana.jpg"))
    expect(asked).toHaveLength(1)

    vi.advanceTimersByTime(2 * MINUTE)
    expect((await signPhotos(supabase, ["ana.jpg"])).get("ana.jpg")).not.toBe(first.get("ana.jpg"))
  })

  it("work for at least half an hour more after they're handed out", async () => {
    await signPhoto(supabase, "carl.jpg")
    expect(asked[0].seconds).toBe(PHOTO_URL_TTL_SECONDS)
    expect(PHOTO_URL_TTL_SECONDS * 1000).toBeGreaterThanOrEqual(60 * MINUTE)
  })

  it("are only asked for when there isn't a recent one", async () => {
    await signPhoto(supabase, "dan.jpg")
    const both = await signPhotos(supabase, ["dan.jpg", "eve.jpg", null, "eve.jpg"])
    expect(asked[1].paths).toEqual(["eve.jpg"])
    expect([...both.keys()].sort()).toEqual(["dan.jpg", "eve.jpg"])
  })

  it("in a downloaded list are made for it, and last their own seven days", async () => {
    const onScreen = await signPhoto(supabase, "fay.jpg")
    const inFile = await signPhotos(supabase, ["fay.jpg"], PHOTO_EXPORT_TTL_SECONDS)
    expect(asked[1]).toEqual({ paths: ["fay.jpg"], seconds: 7 * 24 * 60 * 60 })
    expect(inFile.get("fay.jpg")).not.toBe(onScreen)
    // And a screen never gets a link that works for a week.
    expect(await signPhoto(supabase, "fay.jpg")).toBe(onScreen)
  })
})
