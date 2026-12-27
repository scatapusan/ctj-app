import { vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ConsoleProvider } from "@/components/admin/console"
import { rememberDisciples } from "@/components/admin/disciples/use-disciples"
import { TalkHost } from "@/components/admin/talking"
import type { DisciplesResponse } from "@/lib/api-types"
import { aLifeline, aMeeting, aPerson, everything } from "./disciples"

/** The Disciples screens with a server behind them. The test file mocks next/navigation and @/lib/toast. */

export interface Request {
  method: string
  url: string
  body: Record<string, unknown> | null
}
type Reply = { status?: number; json?: unknown } | "no signal"

export const server = {
  /** Everything that was changed, in order. */
  saved: [] as Request[],
  /** Answer some requests differently. Null for the usual answer. */
  instead: (() => null) as (request: Request) => Reply | null | Promise<Reply | null>,
}

/** What each address gives when it's read. */
export function aServer(reads: Record<string, unknown>) {
  server.saved = []
  server.instead = () => null
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request: Request = { method: init?.method ?? "GET", url: String(input), body: typeof init?.body === "string" ? JSON.parse(init.body) : null }
      if (request.method !== "GET") server.saved.push(request)
      const usual = request.method !== "GET" ? { ok: true, id: request.body?.id, day: request.body?.day } : request.url === "/api/admin/me" ? { authenticated: true } : reads[request.url.split("?")[0]]
      const reply = (await server.instead(request)) ?? { json: usual }
      if (reply === "no signal") throw new TypeError("Failed to fetch")
      return new Response(JSON.stringify(reply.json ?? { ok: true }), { status: reply.status ?? 200 })
    }),
  )
}

/** Paolo's phone, unless it's somebody else's. */
export function asLeader(children: React.ReactNode, { memberId = "paolo", role = "core" as "core" | "admin" } = {}) {
  // What the last test left behind.
  rememberDisciples("nobody", everything())
  return render(
    <ConsoleProvider leader={{ memberId, email: "leader@example.com", role }}>
      {children}
      <TalkHost />
    </ConsoleProvider>,
  )
}

/** What a request says, without its id. */
export const said = ({ method, url, body }: Request) => {
  const { id, ...rest } = body ?? {}
  void id
  return [method, url.replace("/api/admin/", ""), ...(body ? [rest] : [])]
}

export const tap = async (name: string | RegExp, inside: HTMLElement = document.body) => userEvent.click(within(inside).getByRole("button", { name }))
export const dialog = () => screen.getByRole("dialog")
export const once = (check: () => void) => waitFor(check, { timeout: 3000 })

/**
 * Saturday, December 26. Paolo leads the Lifeline that meets tonight, disciples
 * Josh and Zeke, and hopes to disciple Tim. Newest on file first.
 */
const lazarus = aMeeting("dec-19", "2026-12-19", ["paolo", "joshua", "nathaniel"], { lifelineId: "concepcion", studyId: "the-way" })
const alone = aMeeting("dec-16", "2026-12-16", ["joshua"], { studyId: "who-is-this-man" })
export const PEOPLE = [
  aPerson("Chloe", "Natividad", { minor: true, group: "youth", guest: true, lastSeen: { name: "Worship Night", day: "2026-11-28" } }),
  aPerson("Elijah", "Quiambao", { nickname: "Eli", minor: true, group: "youth", wrote: { discipler: "kuya pao", disciples: null, prospects: null, lifelineLeader: "Kuya Paolo" } }),
  aPerson("Timothy", "Garcia-Uy", { nickname: "Tim" }),
  aPerson("Kyla", "Evangelista", { minor: true, group: "youth" }),
  aPerson("Ezekiel", "Tan", { nickname: "Zeke", minor: true, group: "youth" }),
  aPerson("Nathaniel", "Robles", { nickname: "Nate", lastMet: lazarus, covered: ["the-way"] }),
  aPerson("Joshua", "Magno", { nickname: "Josh", lastMet: lazarus, lastOneOnOne: alone, study: { day: "2026-12-19", at: "Concepcion Lifeline" }, covered: ["the-way", "who-is-this-man"] }),
  aPerson("Hannah", "Pascual"),
  aPerson("Paolo", "Marasigan", { nickname: "Pao", core: true, lastMet: lazarus, covered: ["the-way"] }),
]
export const DATA: DisciplesResponse = everything({
  people: PEOPLE,
  links: [
    { disciplerId: "paolo", discipleId: "joshua", kind: "disciple" },
    { disciplerId: "paolo", discipleId: "ezekiel", kind: "disciple" },
    { disciplerId: "paolo", discipleId: "timothy", kind: "prospect" },
    { disciplerId: "hannah", discipleId: "kyla", kind: "disciple" },
  ],
  lifelines: [
    aLifeline("concepcion", [["paolo", "leader"], ["joshua", "co_leader"], ["nathaniel", "member"], ["ezekiel", "member"]], { day: 6, met: [lazarus] }),
    aLifeline("parang", [["hannah", "leader"], ["kyla", "member"]], { day: 1, startTime: "18:00:00", place: "Parang covered court" }),
  ],
})
