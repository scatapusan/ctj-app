import { describe, expect, it } from "vitest"
import { howSoon, inviteForGroup, inviteForParents, inviteForStory, recapForGroup, recapForLeaders, whenWas } from "@/lib/event-texts"

const event = { name: "Youth & YA Fellowship", day: "2027-01-24", startTime: "14:00:00", location: "CTJCC Marikina", mode: "checkin" as const }
const link = "https://ctj.example/attend?event=1"

describe("messages leaders copy", () => {
  it("fills in what we know", () => {
    const text = inviteForGroup(event, link, "2027-01-20")
    expect(text).toContain("Linggo, Jan 24")
    expect(text).toContain("2 PM, CTJCC Marikina")
    expect(text).toContain(link)
    expect(inviteForParents(event, link)).toContain("sa Linggo, Enero 24, 2:00 PM. Gaganapin po ito sa CTJCC Marikina.")
    expect(inviteForStory(event)).toMatch(/^Linggo, Jan 24.*\. 2 PM\. CTJCC Marikina\. Kita-kits!$/)
  })

  it("asks who's coming, but not on the day, when the link would check them in from home", () => {
    expect(inviteForGroup(event, link, "2027-01-23")).toContain("Pupunta ka? I-tap mo na dito")
    expect(inviteForGroup(event, link, "2027-01-24")).not.toContain("Pupunta ka")
  })

  it("leaves out what we don't, with no gaps where it would have been", () => {
    const bare = { ...event, startTime: null, location: null }
    for (const text of [inviteForGroup(bare, link), inviteForParents(bare, link), inviteForStory(bare)]) {
      expect(text).not.toMatch(/null|undefined|, \.|,,|\s{2}|\.\./)
    }
  })

  it("sends people to the sign-up for a retreat", () => {
    const retreat = { ...event, name: "Retreat 2027", mode: "retreat" as const }
    expect(inviteForGroup(retreat, link)).toContain("Mag-sign up na dito")
    expect(inviteForParents(retreat, link)).toContain(`sign-up: ${link}`)
  })
})

describe("the recap", () => {
  const numbers = {
    day: "2027-01-24",
    today: "2027-01-24",
    attended: 27,
    headcount: 34,
    firstTimers: ["Bea", "Josh"],
    next: { day: "2027-02-28", startTime: "14:00" },
  }

  it("counts the room, not just the list, and names nobody", () => {
    const text = recapForGroup(numbers)
    expect(text).toBe("Salamat sa lahat ng dumating kanina! 34 tayo, at 2 ang first time. Kita-kits ulit sa Linggo, Feb 28, 2 PM!")
    expect(text).not.toContain("Bea")
  })

  it("tells leaders who was new and that the list is short", () => {
    const text = recapForLeaders(numbers)
    expect(text).toContain("Bago: Bea, Josh.")
    expect(text).toContain("27 lang sa 34")
  })

  it("knows when it was", () => {
    expect(whenWas("2027-01-24", "2027-01-25")).toBe("kahapon")
    expect(whenWas("2027-01-24", "2027-01-27")).toBe("noong Linggo")
    expect(whenWas("2027-01-24", "2027-02-10")).toBe("noong Jan 24")
  })
})

describe("howSoon", () => {
  it("speaks in days, then weeks", () => {
    const today = "2027-01-10"
    expect(["2027-01-10", "2027-01-11", "2027-01-15", "2027-01-24", "2027-02-28"].map((day) => howSoon(day, today))).toEqual([
      "Ngayon na",
      "Bukas na",
      "5 days pa",
      "2 weeks pa",
      "7 weeks pa",
    ])
    expect(howSoon("2027-01-09", today)).toBe("Kahapon")
    expect(howSoon("2026-11-22", today)).toBe("Noong Nov 22, 2026")
  })
})
