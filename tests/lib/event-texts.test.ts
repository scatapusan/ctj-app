import { describe, expect, it } from "vitest"
import { howSoon, inviteForGroup, inviteForParents, inviteForStory, recapForGroup, recapForLeaders, whenWas } from "@/lib/event-texts"

const event = { name: "Youth & YA Fellowship", day: "2027-01-24", startTime: "14:00:00", location: "CTJCC Marikina", mode: "checkin" as const }
const link = "https://ctj.example/attend?event=1"

describe("messages leaders copy", () => {
  it("fills in what we know", () => {
    const text = inviteForGroup(event, link, "2027-01-20")
    expect(text).toContain("Sunday, Jan 24")
    expect(text).toContain("2 PM, CTJCC Marikina")
    expect(text).toContain(link)
    expect(inviteForParents(event, link)).toContain("on Sunday, January 24, 2:00 PM, at CTJCC Marikina.")
    expect(inviteForStory(event)).toMatch(/^Sunday, Jan 24\. 2 PM\. CTJCC Marikina\. See you there!$/)
  })

  it("asks who's coming, but not on the day, when the link would check them in from home", () => {
    expect(inviteForGroup(event, link, "2027-01-23")).toContain("Coming? Tell us here")
    expect(inviteForGroup(event, link, "2027-01-24")).not.toContain("Coming?")
  })

  it("leaves out what we don't, with no gaps where it would have been", () => {
    const bare = { ...event, startTime: null, location: null }
    for (const text of [inviteForGroup(bare, link), inviteForParents(bare, link), inviteForStory(bare)]) {
      expect(text).not.toMatch(/null|undefined|, \.|,,|\s{2}|\.\./)
    }
  })

  it("sends people to the sign-up for a retreat", () => {
    const retreat = { ...event, name: "Retreat 2027", mode: "retreat" as const }
    expect(inviteForGroup(retreat, link)).toContain("Sign up here")
    expect(inviteForParents(retreat, link)).toContain(`sign-up form is here: ${link}`)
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
    expect(text).toBe("Thank you to everyone who came today! There were 34 of us, and 2 came for the first time. See you again on Sunday, Feb 28, 2 PM!")
    expect(text).not.toContain("Bea")
  })

  it("tells leaders who was new and that the list is short", () => {
    const text = recapForLeaders(numbers)
    expect(text).toContain("New: Bea, Josh.")
    expect(text).toContain("Only 27 of the 34")
  })

  it("knows when it was", () => {
    expect(whenWas("2027-01-24", "2027-01-25")).toBe("yesterday")
    expect(whenWas("2027-01-24", "2027-01-27")).toBe("on Sunday")
    expect(whenWas("2027-01-24", "2027-02-10")).toBe("on Jan 24")
  })
})

describe("howSoon", () => {
  it("speaks in days, then weeks", () => {
    const today = "2027-01-10"
    expect(["2027-01-10", "2027-01-11", "2027-01-15", "2027-01-24", "2027-02-28"].map((day) => howSoon(day, today))).toEqual([
      "Today",
      "Tomorrow",
      "In 5 days",
      "In 2 weeks",
      "In 7 weeks",
    ])
    expect(howSoon("2027-01-09", today)).toBe("Yesterday")
    expect(howSoon("2026-11-22", today)).toBe("Nov 22, 2026")
  })
})
