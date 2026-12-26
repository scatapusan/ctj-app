// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast }))

import { print, saveFile, saveFrom, saveOnTap } from "@/lib/save-file"

/** The app on an iPhone's home screen has no downloads: a file would open in place of it, with no way back. */
let share: ReturnType<typeof vi.fn>
let clicked: { href: string; download: string }[]
const no = (name: string) => new DOMException("no", name)

function onAnIPhone() {
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { standalone: true, share }))
}
beforeEach(() => {
  share = vi.fn().mockResolvedValue(undefined)
  clicked = []
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download })
  })
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:picture", revokeObjectURL: () => {} }))
  vi.stubGlobal("fetch", vi.fn(async () => new Response("a,b", { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="retreat.csv"' } })))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.useRealTimers()
})

const picture = () => new File(["x"], "poster.png", { type: "image/png" })

it("downloads a file everywhere else", async () => {
  expect(await saveFile(picture())).toBe(true)
  expect(await saveFrom("/api/admin/attendance/export?eventId=1")).toBe(true)
  expect(clicked).toEqual([
    { href: "blob:picture", download: "poster.png" },
    { href: `${window.location.origin}/api/admin/attendance/export?eventId=1`, download: "" },
  ])
  expect(share).not.toHaveBeenCalled()
})

it("hands the real file to the share sheet in the app on an iPhone, and doesn't talk about downloads", async () => {
  onAnIPhone()
  expect(await saveFile(picture())).toBe(false)
  expect(share.mock.calls[0][0].files[0].name).toBe("poster.png")
  // The server's own name for it, without the letters part, which iPhones don't share.
  expect(await saveFrom("/api/admin/attendance/export?eventId=1")).toBe(false)
  expect(share.mock.calls[1][0].files[0]).toMatchObject({ name: "retreat.csv", type: "text/csv" })
  expect(clicked).toEqual([])
})

it("asks for another tap when getting the file ready took too long for the first one", async () => {
  onAnIPhone()
  share.mockRejectedValueOnce(no("NotAllowedError"))
  await saveFile(picture())
  expect(toast.info).toHaveBeenCalledWith("It's ready", expect.anything())
  toast.info.mock.calls[0][1].action.onClick()
  expect(share).toHaveBeenCalledTimes(2)
})

it("says nothing when they changed their mind, and what to do when it can't be shared", async () => {
  onAnIPhone()
  share.mockRejectedValueOnce(no("AbortError"))
  await saveFile(picture())
  expect(toast.error).not.toHaveBeenCalled()
  share.mockRejectedValueOnce(no("DataError"))
  await saveFile(picture())
  expect(toast.error).toHaveBeenCalledWith("Couldn't save it here", expect.anything())
})

it("doesn't share the page that says no", async () => {
  onAnIPhone()
  vi.mocked(fetch).mockResolvedValue(new Response("{}", { status: 401 }))
  await expect(saveFrom("/api/admin/attendance/export?eventId=1")).rejects.toThrow("401")
  expect(share).not.toHaveBeenCalled()
})

it("leaves a link to a file alone, except in the app on an iPhone", () => {
  const link = Object.assign(document.createElement("a"), { href: "/calendar?event=1", download: "" })
  const tap = () => ({ preventDefault: vi.fn(), currentTarget: link }) as unknown as React.MouseEvent<HTMLAnchorElement>
  const elsewhere = tap()
  saveOnTap(elsewhere)
  expect(elsewhere.preventDefault).not.toHaveBeenCalled()
  onAnIPhone()
  const here = tap()
  saveOnTap(here)
  expect(here.preventDefault).toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledWith(`${window.location.origin}/calendar?event=1`)
})

it("says so when printing does nothing in the app on an iPhone, and only then", () => {
  vi.useFakeTimers()
  const printed = vi.fn()
  vi.stubGlobal("print", printed)
  print()
  vi.advanceTimersByTime(5000)
  expect(printed).toHaveBeenCalledTimes(1)
  expect(toast.info).not.toHaveBeenCalled()

  onAnIPhone()
  printed.mockImplementationOnce(() => window.dispatchEvent(new Event("beforeprint")))
  print()
  vi.advanceTimersByTime(5000)
  expect(toast.info).not.toHaveBeenCalled()
  print()
  vi.advanceTimersByTime(5000)
  expect(toast.info).toHaveBeenCalledTimes(1)
})
