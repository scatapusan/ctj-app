// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", () => ({ api }))

import { uploadPhoto } from "@/lib/upload-photo"

/** What a phone's camera makes. jsdom can't draw, so the "photo" that comes out says how big it was drawn. */
const PHOTO = { width: 3000, height: 4000 }

beforeEach(() => {
  api.mockReset().mockResolvedValue({ path: "photo-1.jpg" })
  vi.stubGlobal("Image", class {
    src = ""
    naturalWidth = PHOTO.width
    naturalHeight = PHOTO.height
    async decode() {}
  })
  URL.createObjectURL = () => "blob:photo"
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ fillRect() {}, drawImage() {} } as never)
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done) {
    done(new Blob([`${this.width}x${this.height}`], { type: "image/jpeg" }))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const sentFor = async (kind: "profile" | "baby") => {
  await uploadPhoto(new File(["a big one"], "IMG_2041.HEIC"), kind)
  const form = api.mock.calls[0][1].body as FormData
  return { kind: form.get("kind"), size: await (form.get("file") as File).text() }
}

describe("a photo, before it's sent", () => {
  it("is made small for a profile: a circle in a list that every leader downloads", async () => {
    expect(await sentFor("profile")).toEqual({ kind: "profile", size: "384x512" })
  })

  it("stays big enough for a projector when it's for the guessing game", async () => {
    expect(await sentFor("baby")).toEqual({ kind: "baby", size: "1200x1600" })
  })
})
