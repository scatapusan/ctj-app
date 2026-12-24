import { describe, expect, it } from "vitest"
import { eventToIcs } from "@/lib/ics"

const event = { id: "e1", name: "Youth & YA; Fellowship, Niño", day: "2027-01-24", startTime: "14:00:00", location: "CTJCC Marikina, 2nd floor" }
const make = (patch = {}) => eventToIcs({ ...event, ...patch }, "https://ctj.example/attend?event=e1", new Date("2027-01-01T00:00:00Z"))

describe("the calendar file", () => {
  it("starts at two in the afternoon in Marikina, wherever the phone is", () => {
    expect(make()).toContain("DTSTART:20270124T060000Z")
  })

  it("takes the whole day when there's no time yet", () => {
    const file = make({ startTime: null, location: null })
    expect(file).toContain("DTSTART;VALUE=DATE:20270124\r\nDTEND;VALUE=DATE:20270125")
    expect(file).not.toContain("LOCATION")
  })

  it("escapes what the format needs escaped, and folds long lines without breaking letters", () => {
    const file = make({ name: "Ñ".repeat(60) })
    expect(make()).toContain("SUMMARY:Youth & YA\\; Fellowship\\, Niño")
    for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
    expect(file.replace(/\r\n /g, "")).toContain("Ñ".repeat(60))
  })
})
