import { describe, expect, it } from "vitest"
import {
  helloToParent,
  helloToThem,
  howSoon,
  inviteForGroup,
  inviteForParents,
  inviteForStory,
  recapForGroup,
  recapForLeaders,
  whenLong,
  whenNext,
  whenWas,
} from "@/lib/event-texts"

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
    // The questions start on a new line, or a chat takes them for part of the link.
    expect(inviteForParents(retreat, link)).toContain(`If it's okay with you po, your child can sign up here: ${link}\nIf you have`)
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

describe("when the next one is", () => {
  const next = { day: "2027-01-25", startTime: "15:00:00" }

  it("is today, when it's today", () => {
    expect(whenNext(next, "2027-01-25")).toBe("today at 3 PM")
    expect(whenNext(next, "2027-01-24")).toBe("on Monday, Jan 25, 3 PM")
    expect(whenNext(next, "2027-01-24", whenLong)).toBe("on Monday, January 25, 3 PM")
    expect(recapForGroup({ day: "2027-01-10", today: "2027-01-25", attended: 9, headcount: null, firstTimers: [], next })).toMatch(
      / See you again today at 3 PM!$/,
    )
  })

  it("leaves out a time nobody has set", () => {
    expect(whenNext({ ...next, startTime: null }, "2027-01-25")).toBe("today")
    expect(whenNext({ ...next, startTime: null }, "2027-01-24")).toBe("on Monday, Jan 25")
  })
})

/** Word for word, because for many people these are the first thing they hear from the church. */
describe("a message to one person", () => {
  const about = { name: "Chloe", me: "Paolo", next: "on Monday, January 25, 3 PM" }

  it("to a parent says who is writing, and why", () => {
    expect(helloToParent("welcome", about)).toBe(
      "Good day po! This is Paolo from the youth ministry of CTJCC Marikina. Chloe joined us at our Youth and Young Adults fellowship, and we just wanted to introduce ourselves. Our next fellowship is on Monday, January 25, 3 PM. If you have any questions, please message me po. Thank you!",
    )
    expect(helloToParent("missed", { ...about, next: null })).toBe(
      "Good day po! This is Paolo from the youth ministry of CTJCC Marikina. We've been thinking of Chloe, and we hope all is well. If you have any questions, please message me po. Thank you!",
    )
    expect(helloToParent("birthday", about)).toBe(
      "Good day po! This is Paolo from the youth ministry of CTJCC Marikina. Happy birthday to Chloe from all of us at CTJ! God bless po!",
    )
  })

  it("after somebody's first retreat is about the retreat", () => {
    const camper = { ...about, retreat: "Encounter Retreat" }
    expect(helloToParent("welcome", camper)).toContain("Chloe joined us at Encounter Retreat, and we just wanted to introduce ourselves.")
    expect(helloToThem("welcome", camper)).toContain("Thank you for coming to Encounter Retreat, we're so glad you were with us!")
    // "The next one" would be the next retreat.
    expect(helloToThem("welcome", camper)).toContain("Our next fellowship is on Monday, January 25, 3 PM.")
  })

  it("to someone who is 18 or over always has a name on it", () => {
    expect(helloToThem("welcome", about)).toBe(
      "Hi Chloe! This is Paolo from CTJ Youth & YA. Thank you for coming, we're so glad you were with us! What did you think? The next one is on Monday, January 25, 3 PM. Hope to see you there!",
    )
    expect(helloToThem("missed", { ...about, next: null })).toBe(
      "Hi Chloe! This is Paolo from CTJ. We were thinking of you. How have you been? No pressure, we'd just love to hear how you're doing.",
    )
    expect(helloToThem("birthday", about)).toBe(
      "Happy birthday, Chloe! This is Paolo from CTJ. We're glad you're with us, and we're praying for you today.",
    )
  })
})
