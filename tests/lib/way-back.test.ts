import { describe, expect, it } from "vitest"
import { personHref, wayBack } from "@/components/admin/people/person-href"

const LIFELINE = "11111111-1111-4111-8111-111111111111"
const from = (href: string) => new URL(href, "https://ctj.example").searchParams.get("from")

describe("the way back from a person's page", () => {
  it("goes to where their name was tapped", () => {
    expect(wayBack(from(personHref("kyla", `lifeline-${LIFELINE}`)))).toEqual({ href: `/admin/disciples/lifelines/${LIFELINE}`, label: "Lifeline" })
    expect(wayBack(from(personHref("kyla", "everyone")))).toEqual({ href: "/admin/disciples?view=everyone", label: "Disciples" })
  })

  it("is the list of people otherwise, whatever a link says", () => {
    for (const said of [from(personHref("kyla")), "", "https://evil.example", "//evil.example", "lifeline-../../x", "constructor", "toString"]) {
      expect(wayBack(said), String(said)).toBeNull()
    }
  })
})
