import { beforeEach, describe, expect, it, vi } from "vitest"

const google = vi.hoisted(() => ({
  sent: [] as { method: string; url: string; values?: string[][] }[],
  tabs: ["Members", "Attendance"],
  emails: [["Email"], ["bea@x.test"]],
}))
vi.mock("google-auth-library", () => ({
  GoogleAuth: class {
    async request({ method, url, data }: { method: string; url: string; data?: { values?: string[][] } }) {
      const path = decodeURIComponent(url).replace("https://sheets.googleapis.com/v4/spreadsheets/SHEET", "")
      google.sent.push({ method, url: path, values: data?.values })
      if (path.startsWith("?fields")) return { data: { sheets: google.tabs.map((title) => ({ properties: { title } })) } }
      if (path === "/values/'Members'!C:C") return { data: { values: google.emails } }
      return { data: {} }
    }
  },
}))

import { attendanceToRow, exportAllToSheet, syncAttendanceToSheet, syncMemberToSheet } from "@/lib/google-sheets"
import type { Member } from "@/lib/types"

const changes = () => google.sent.filter(({ method }) => method !== "GET").map(({ method, url }) => `${method} ${url.split("?")[0]}`)
const at = "2026-11-22T07:05:00Z"

beforeEach(() => {
  vi.stubEnv("GOOGLE_SHEET_ID", "SHEET")
  google.sent.length = 0
  google.tabs = ["Members", "Attendance"]
})

describe("what goes in the ministry's sheet", () => {
  it("shows Manila time, from a server that runs on UTC", () => {
    // 3:05 PM on Sunday. The sheet used to say 7:05 AM.
    expect(attendanceToRow("Juan", "j@x.test", "Fellowship", at)[3]).toBe("11/22/2026 3:05 PM")
    // 7:30 AM on retreat morning. The sheet used to put it on Saturday night.
    expect(attendanceToRow("Ana", "a@x.test", "Retreat", "2026-08-29T23:30:00Z")[3]).toBe("8/30/2026 7:30 AM")
  })

  it("writes before it clears, so a dropped connection never leaves it empty", async () => {
    await exportAllToSheet([], [{ memberName: "Juan", email: "j@x.test", eventName: "Fellowship", checkedInAt: at }])
    expect(changes()).toEqual([
      "PUT /values/'Members'!A1",
      "POST /values/'Members'!A2:AE:clear",
      "PUT /values/'Attendance'!A1",
      "POST /values/'Attendance'!A3:D:clear",
    ])
    expect(google.sent.find(({ url }) => url.startsWith("/values/'Attendance'!A1"))?.values).toHaveLength(2)
  })

  it("updates someone's own row, or adds one", async () => {
    const member = { email: "Bea@x.test", first_name: "Bea", last_name: "Peña" } as Member
    await syncMemberToSheet(member)
    expect(changes()).toEqual(["PUT /values/'Members'!A2"])
    google.sent.length = 0
    await syncMemberToSheet({ ...member, email: "new@x.test" })
    expect(changes()).toEqual(["POST /values/'Members'!A:AE:append"])
  })

  it("makes a missing tab, with its headings, before adding to it", async () => {
    google.tabs = ["Members"]
    await syncAttendanceToSheet("Bea", "bea@x.test", "Fellowship", at)
    expect(changes()).toEqual(["POST :batchUpdate", "PUT /values/'Attendance'!A1", "POST /values/'Attendance'!A:D:append"])
  })
})
