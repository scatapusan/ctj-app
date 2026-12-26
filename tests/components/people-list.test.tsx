// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

/** As Next does it: whatever changes the address is seen by useSearchParams. */
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  const listeners = new Set<() => void>()
  const replaceState = window.history.replaceState.bind(window.history)
  window.history.replaceState = (...args: Parameters<History["replaceState"]>) => {
    replaceState(...args)
    listeners.forEach((listener) => listener())
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  return {
    usePathname: () => "/admin/members",
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})

import { ConsoleProvider } from "@/components/admin/console"
import { readView, rememberPeople, saveView, type ListPerson } from "@/components/admin/people/list-memory"
import { PeopleList } from "@/components/admin/people/people-list"

const person = (firstName: string, over: Partial<ListPerson> = {}): ListPerson => ({
  memberId: firstName.toLowerCase(), firstName, lastName: "Cruz", nickname: null, photoUrl: null, group: "youth", core: false,
  guest: false, admin: false, steps: 1, lastSeen: null, kind: "steady", pinUnset: false,
  milestones: { completed_reach: false, completed_fresh_start: false, completed_freedom_day: false, completed_grand_day: false, baptized_in_water: false },
  ...over,
})
const PEOPLE = [person("Ana", { core: true, group: "ya" }), person("Ben"), person("Carlo", { pinUnset: true })]

/** Where the page is. Bringing something into view moves the whole page, as it does in a browser. */
let pageAt: number

beforeEach(() => {
  pageAt = 0
  window.scrollTo = ((_x: number, y: number) => void (pageAt = y)) as typeof window.scrollTo
  Element.prototype.scrollIntoView = () => void (pageAt = 212)
  sessionStorage.clear()
  window.history.replaceState(null, "", "/admin/members")
  vi.stubGlobal("fetch", async (url: string) =>
    new Response(JSON.stringify(url === "/api/admin/me" ? { authenticated: true } : { people: PEOPLE }), { status: 200 }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = () =>
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "admin@example.com", role: "admin" }}>
      <PeopleList />
    </ConsoleProvider>,
  )
const names = () => screen.getAllByRole("link").map((link) => link.id.replace("person-", ""))
const chip = (name: RegExp) => within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name })

describe("the filters", () => {
  it("work on a phone that has never heard of URLSearchParams.size", async () => {
    const size = Object.getOwnPropertyDescriptor(URLSearchParams.prototype, "size")!
    delete (URLSearchParams.prototype as { size?: number }).size
    try {
      open()
      await screen.findByText("3 people")
      await userEvent.click(chip(/^Core/))
      expect(window.location.search).toBe("?show=core")
      expect(names()).toEqual(["ana"])
      await userEvent.selectOptions(screen.getByLabelText("Seminar record"), "No Fresh Start yet")
      expect(window.location.search).toBe("?show=core&without=fresh-start")
      await userEvent.selectOptions(screen.getByLabelText("Seminar record"), "Seminars: any")
      await userEvent.click(chip(/^Everyone/))
      expect(window.location.search).toBe("")
      expect(names()).toEqual(["ana", "ben", "carlo"])
    } finally {
      Object.defineProperty(URLSearchParams.prototype, "size", size)
    }
  })
})

describe("coming back from someone's page", () => {
  const leftAt = (filters: string) => {
    rememberPeople("me", PEOPLE)
    saveView({ search: "", scroll: 2689, filters, opened: "carlo" })
  }

  it("lands where the leader was, and stays there", async () => {
    leftAt("")
    open()
    expect(pageAt).toBe(2689)
    expect(document.activeElement?.id).toBe("person-carlo")
    await waitFor(() => expect(screen.getByText("3 people")).toBeInTheDocument())
    expect(pageAt).toBe(2689)
  })

  it("starts at the top of a list with other filters", () => {
    leftAt("?show=youth")
    open()
    expect(pageAt).toBe(0)
  })

  it("gives the place back once, so a refresh after that starts at the top", () => {
    leftAt("")
    open()
    expect(readView()).toMatchObject({ scroll: 0, opened: null })
  })
})
