// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { ConsoleProvider } from "@/components/admin/console"
import { OldApp } from "@/components/admin/tools/old-app"
import type { RepairsResponse } from "@/lib/api-types"

const born = (memberId: string, name: string, edited = false) => ({
  memberId, name, edited, birthdate: "2008-05-03", stored: "May 3, 2008", probably: "May 4, 2008",
})
const PEOPLE = [born("ana", "Ana Cruz"), born("ben", "Ben Diaz"), born("carl", "Carl Go", true)]

let left: RepairsResponse
let sent: Record<string, unknown>[]
/** What the server does with a request, and what's left after it. */
let answer: () => { reply: unknown; then: RepairsResponse }

const some = (over: Partial<RepairsResponse> = {}): RepairsResponse => ({ birthdays: { count: 0, people: [] }, photos: { count: 0 }, sheet: false, ...over })

beforeEach(() => {
  sent = []
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/me") return new Response(JSON.stringify({ authenticated: true }))
    sent.push(JSON.parse(String(init!.body)))
    const { reply, then } = answer()
    left = then
    return new Response(JSON.stringify(reply))
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Page() {
  const [repairs, setRepairs] = useState(left)
  return <OldApp repairs={repairs} stale={false} onChanged={async () => setRepairs(left)} />
}
const open = () =>
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "admin@example.com", role: "admin" }}>
      <Page />
    </ConsoleProvider>,
  )
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }))

describe("birthdays from the old app", () => {
  it("moves the people who are checked, and nobody else", async () => {
    left = some({ birthdays: { count: 2, people: PEOPLE } })
    answer = () => ({ reply: { ok: true, moved: 1 }, then: some() })
    open()
    // Someone whose details changed since starts out unchecked.
    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "true", "false"])
    await userEvent.click(screen.getByRole("checkbox", { name: /Ben Diaz/ }))
    await tap("Move 1 a day later")
    await tap("Move them a day later")
    await waitFor(() => expect(sent).toEqual([{ action: "birthdays", late: { ana: "2008-05-03" } }]))
    expect(await screen.findByText("1 birthday moved one day later.")).toBeInTheDocument()
  })
})

describe("photos from the old app", () => {
  it("links to the people whose photo couldn't be copied", async () => {
    left = some({ photos: { count: 18 } })
    answer = () => ({ reply: { done: 16, failed: [{ memberId: "ana", name: "Ana Cruz" }, { memberId: "ben", name: "Ben Diaz" }] }, then: some({ photos: { count: 2 } }) })
    open()
    await tap("Bring them over")
    expect((await screen.findByRole("link", { name: "Ana Cruz" })).getAttribute("href")).toBe("/admin/members/ana")
    expect(screen.getByRole("link", { name: "Ben Diaz" })).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent("16 photos brought over.")
  })

  it("says that the old copies are still on Bubble", async () => {
    left = some({ photos: { count: 18 } })
    answer = () => ({ reply: { done: 18, failed: [] }, then: some() })
    open()
    await tap("Bring them over")
    expect(await screen.findByText(/stay on Bubble until you delete them there/)).toBeInTheDocument()
  })
})
