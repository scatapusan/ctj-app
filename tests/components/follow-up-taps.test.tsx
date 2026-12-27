// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import type { CarePerson } from "@/lib/api-types"

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/follow-up", useRouter: () => ({}) }))

import { ConsoleProvider } from "@/components/admin/console"
import { FollowUp } from "@/components/admin/follow-up/follow-up"

/**
 * People tap twice to be sure. "Not now" for one person used to say "I'll say hello"
 * for whoever's card was under the sheet.
 */
const person = (memberId: string, firstName: string): CarePerson => ({
  memberId,
  firstName,
  lastName: "Santos",
  nickname: null,
  photoUrl: null,
  group: "youth",
  core: false,
  kind: "first-timer",
  steps: 1,
  last: { eventId: "e2", name: "Worship Night", day: "2026-11-27" },
  invitedBy: null,
  latest: null,
  minor: true,
})

let saved: unknown[]
beforeEach(() => {
  saved = []
  const lists = { enabled: true, firstTimers: [person("m1", "Bea"), person("m2", "Migs")], missing: [], unsure: [], recentEvents: [], completeLists: 2 }
  vi.stubGlobal("fetch", async (url: string, options: RequestInit = {}) => {
    if (options.method === "POST") saved.push(JSON.parse(String(options.body)))
    return new Response(JSON.stringify(url === "/api/admin/follow-ups" ? lists : { authenticated: true }))
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** A finger at one place on the screen, a moment after the last one. */
async function tap(target: HTMLElement, clientX: number, clientY: number) {
  await act(() => new Promise((resolve) => setTimeout(resolve, 60)))
  fireEvent.click(target, { detail: 1, clientX, clientY })
}

it("counts a second tap on the same spot as the same tap", async () => {
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "core@example.com", role: "core" }}>
      <FollowUp />
    </ConsoleProvider>,
  )
  await tap(await screen.findByRole("button", { name: "More about Bea" }), 320, 200)
  const notNow = within(await screen.findByRole("dialog")).getByRole("button", { name: /Not now/ })
  const migs = screen.getByRole("button", { name: "I'll say hello to Migs", hidden: true })

  await tap(notNow, 180, 500)
  await tap(migs, 184, 503)
  await waitFor(() => expect(saved).toMatchObject([{ memberId: "m1", action: "not_now" }]))

  // Somewhere else, a quick tap is a new one.
  await tap(migs, 180, 300)
  await waitFor(() => expect(saved).toMatchObject([{ memberId: "m1", action: "not_now" }, { memberId: "m2", action: "claimed" }]))
})
