import { beforeEach, describe, expect, it, vi } from "vitest"

const { google, GoogleAuth } = await vi.hoisted(() => import("../helpers/google-sheet"))
vi.mock("google-auth-library", () => ({ GoogleAuth }))

import { removeFromSheets } from "@/lib/attend-sheets"
import { attendanceToRow, exportAllToSheet, removeFromSheet, syncAttendanceToSheet, syncMemberToSheet } from "@/lib/google-sheets"
import type { Member } from "@/lib/types"

const person = (first: string, last: string, email = `${first.toLowerCase()}@x.test`) =>
  ({ email, first_name: first, last_name: last }) as Member
const came = (first: string, last: string, at: string) => ({
  memberName: `${first} ${last}`, email: `${first.toLowerCase()}@x.test`, eventName: "Fellowship", checkedInAt: at,
})
const at = "2026-11-22T07:05:00Z"
/** Name and email, for the people in the Members tab. */
const members = () => google.see("Members").slice(1).map((row) => row.split("|").filter((_, i) => i === 0 || i === 2).join(" "))
const changes = () => google.sent.filter((call) => !call.startsWith("GET"))

const ANA = person("Ana", "Cruz")
const BEN = person("Ben", "Diaz")

beforeEach(() => {
  vi.stubEnv("GOOGLE_SHEET_ID", "SHEET")
  google.reset()
})

describe("what goes in the ministry's sheet", () => {
  it("shows Manila time, from a server that runs on UTC", () => {
    // 3:05 PM on Sunday, and 7:30 AM on retreat morning.
    expect(attendanceToRow("Juan", "j@x.test", "Fellowship", at)[3]).toBe("11/22/2026 3:05 PM")
    expect(attendanceToRow("Ana", "a@x.test", "Retreat", "2026-08-29T23:30:00Z")[3]).toBe("8/30/2026 7:30 AM")
  })

  it("makes a missing tab, with its headings, before adding to it", async () => {
    await syncAttendanceToSheet("Bea", "bea@x.test", "Fellowship", at)
    expect(google.see("Attendance")).toEqual(["Full Name|Email|Event|Checked In At", "Bea|bea@x.test|Fellowship|11/22/2026 3:05 PM"])
  })

  it("updates someone's own row, or adds one", async () => {
    await exportAllToSheet([ANA, BEN], [])
    await syncMemberToSheet({ ...BEN, email: "Ben@x.test", last_name: "Dizon" })
    await syncMemberToSheet(person("New", "Face"))
    expect(members()).toEqual(["Ana Cruz ana@x.test", "Ben Dizon Ben@x.test", "New Face new@x.test"])
  })

  it("follows a corrected email, instead of adding the person again", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at), came("Ben", "Diaz", at)])
    await syncMemberToSheet({ ...ANA, email: "ana.cruz@x.test" }, "ana@x.test")
    expect(members()).toEqual(["Ana Cruz ana.cruz@x.test", "Ben Diaz ben@x.test"])
    // Her check-ins too, or deleting her later would leave them behind.
    expect(google.see("Attendance").slice(1).map((row) => row.split("|")[1])).toEqual(["ana.cruz@x.test", "ben@x.test"])
  })
})

describe("copying everything", () => {
  it("leaves nothing beside the rows, where it would be about somebody else", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at), came("Ben", "Diaz", at)])
    google.type("Members", 1, "AF", "Allergies")
    google.type("Members", 2, "AF", "Ana: peanuts")
    google.type("Attendance", 2, "G", "Ana paid 200")
    google.pin("Members", 3, "A", "Ben rides with Kuya Pao")
    // Someone new sorts first, so every row moves down by one.
    await exportAllToSheet([person("Zed", "Abad"), ANA, BEN], [came("Zed", "Abad", at), came("Ana", "Cruz", at)])
    expect(members()).toEqual(["Zed Abad zed@x.test", "Ana Cruz ana@x.test", "Ben Diaz ben@x.test"])
    const everything = [...google.see("Members"), ...google.see("Attendance"), ...google.notes("Members")].join()
    expect(everything).not.toMatch(/Allergies|peanuts|paid 200|Kuya Pao/)
  })

  it("takes out the rows that are left over below", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at), came("Ben", "Diaz", at)])
    await exportAllToSheet([BEN], [])
    expect(members()).toEqual(["Ben Diaz ben@x.test"])
    expect(google.see("Attendance")).toHaveLength(1)
  })

  it("never asks Google to clear past the edge of a tab, which it refuses", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at)])
    google.trim("Members", 3, 31)
    google.trim("Attendance", 2, 4)
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at)])
    expect(members()).toHaveLength(2)
  })

  it("writes before it clears, so a dropped connection never leaves it empty", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at)])
    google.sent.length = 0
    google.refuseWhen((call) => call.includes("updateCells"))
    await expect(exportAllToSheet([ANA], [])).rejects.toThrow()
    expect(changes()[0]).toBe("PUT /values/'Members'!A1")
    expect(members()).toContain("Ana Cruz ana@x.test")
  })
})

describe("taking someone out", () => {
  it("removes every row of theirs from both tabs, with what was typed beside them, and nobody else's", async () => {
    await exportAllToSheet([ANA, BEN], [came("Ana", "Cruz", at), came("Ben", "Diaz", at), came("Ana", "Cruz", at)])
    google.type("Members", 2, "AF", "Ana: peanuts")
    google.pin("Attendance", 2, "A", "Ana's mom picks her up")
    google.type("Members", 3, "AF", "Ben: none")
    await removeFromSheet(" Ana@x.test")
    expect(members()).toEqual(["Ben Diaz ben@x.test"])
    expect(google.see("Members")[1]).toMatch(/Ben: none$/)
    expect(google.see("Attendance").slice(1)).toEqual(["Ben Diaz|ben@x.test|Fellowship|11/22/2026 3:05 PM"])
    expect(google.notes("Attendance")).toEqual([])
  })

  it("has nothing to do for someone who was never copied, or in a sheet without the tabs", async () => {
    await removeFromSheet("nobody@x.test")
    await exportAllToSheet([ANA], [])
    await removeFromSheet("nobody@x.test")
    expect(members()).toEqual(["Ana Cruz ana@x.test"])
  })

  it("doesn't keep an admin waiting for a Google that never answers", async () => {
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "app@example.test")
    vi.stubEnv("GOOGLE_PRIVATE_KEY", "not a key")
    vi.useFakeTimers()
    try {
      google.goSilent()
      const answer = removeFromSheets("ana@x.test")
      await vi.advanceTimersByTimeAsync(10_000)
      expect(await answer).toBe("left")
    } finally {
      vi.useRealTimers()
    }
  })
})
