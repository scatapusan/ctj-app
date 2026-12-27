// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

type Said = { kind: string; message: string; description?: string; action?: { label: string; onClick: () => void } }
const toasts = vi.hoisted(() => [] as Said[])
vi.mock("@/lib/toast", () => {
  const note = (kind: string) => (message: string, options?: Omit<Said, "kind" | "message">) => void toasts.push({ kind, message, ...options })
  return { toast: { success: note("success"), error: note("error"), info: note("info"), warning: note("warning") } }
})
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { Disciples } from "@/components/admin/disciples/disciples"
import type { DiscipleLink, DisciplesResponse } from "@/lib/api-types"
import { asLeader, aServer, DATA, dialog, once, PEOPLE, server, tap } from "../helpers/disciples-page"
import { aPerson } from "../helpers/disciples"

/** Paolo's phone, with a page from before another leader changed something. */
beforeEach(() => {
  toasts.length = 0
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T17:00:00+08:00") })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The database: who disciples whom, whatever this phone thinks. It answers like the real one. */
const truth = new Map<string, string>()
const linksNow = (): DiscipleLink[] => [...truth].map(([discipleId, disciplerId]) => ({ disciplerId, discipleId, kind: "disciple" }))
function twoLeaders(people = PEOPLE) {
  server.instead = ({ method, url, body }) => {
    if (!url.endsWith("/disciples")) return null
    if (method === "GET") return { json: { ...DATA, people, links: linksNow() } }
    const { disciplerId, discipleId, insteadOf } = body as Record<string, string>
    const now = truth.get(discipleId)
    if (now && now !== disciplerId && now !== insteadOf) {
      const { firstName, lastName, nickname } = people.find((one) => one.memberId === now)!
      return { status: 409, json: { error: `${firstName} ${lastName} disciples them now.`, code: "SOMEONE_ELSE", discipler: { memberId: now, firstName, lastName, nickname } } }
    }
    if (method !== "POST") {
      truth.delete(discipleId)
      return null
    }
    truth.set(discipleId, disciplerId)
    return { json: { ok: true, was: now ?? null } }
  }
}
async function open(view: string, data: DisciplesResponse = DATA) {
  window.history.replaceState(null, "", `/admin/disciples?view=${view}`)
  aServer({ "/api/admin/disciples": data })
  asLeader(<Disciples origin="https://ctj.test" />)
  await (view === "names" ? screen.findByText(/to connect\. Say yes/) : screen.findByRole("button", { name: "Choose a discipler for Chloe" }))
  truth.clear()
  for (const { discipleId, disciplerId, kind } of data.links) if (kind === "disciple") truth.set(discipleId, disciplerId)
  twoLeaders(data.people)
}
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 750))
const chooseMe = async () => {
  await tap("Choose a discipler for Chloe")
  await userEvent.click(within(dialog()).getByRole("button", { name: /Marasigan/ }))
}
const loads = () => vi.mocked(fetch).mock.calls.filter(([url, init]) => url === "/api/admin/disciples" && (init?.method ?? "GET") === "GET").length

describe("someone who has a discipler since this page loaded", () => {
  it("isn't taken away: it says who it is, asks, and loads afresh", async () => {
    await open("everyone")
    truth.set("chloe", "hannah")
    await chooseMe()
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Move Chloe to you\?.*Hannah Pascual disciples Chloe now\. Talk with Hannah first/)
    expect(truth.get("chloe")).toBe("hannah")
    await tap("Leave it as it is")
    expect(screen.queryByRole("button", { name: "Choose a discipler for Chloe" })).not.toBeInTheDocument()
    expect(server.saved).toHaveLength(1)
    // It's no failure, so nothing says it was.
    expect(toasts).toEqual([])
    await once(() => expect(loads()).toBe(2))
  })

  it("is moved once this leader says so, and Undo gives them back to whoever it really was", async () => {
    await open("everyone")
    truth.set("chloe", "hannah")
    await chooseMe()
    // It came up by itself, right where the next tap was going. That one isn't an answer.
    await userEvent.click(await screen.findByRole("button", { name: "Move Chloe" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    await aMoment()
    await tap("Move Chloe")
    await once(() => expect(toasts).toMatchObject([{ kind: "success", message: "Chloe is your disciple now" }]))
    expect(server.saved.at(-1)!.body).toEqual({ disciplerId: "paolo", discipleId: "chloe", kind: "disciple", insteadOf: "hannah" })
    toasts[0].action!.onClick()
    await once(() => expect(truth.get("chloe")).toBe("hannah"))
  })

  // Hannah said yes and then Undo, while Paolo was reading the question.
  it("goes back to nobody when the other leader had taken it back by then", async () => {
    await open("everyone")
    truth.set("chloe", "hannah")
    await chooseMe()
    await screen.findByRole("alertdialog")
    truth.delete("chloe")
    await aMoment()
    await tap("Move Chloe")
    await once(() => expect(toasts).toHaveLength(1))
    expect(truth.get("chloe")).toBe("paolo")
    toasts[0].action!.onClick()
    await once(() => expect(truth.has("chloe")).toBe(false))
    expect(await screen.findByRole("button", { name: "Choose a discipler for Chloe" })).toBeInTheDocument()
  })

  it("is asked about again when a third leader was quicker still", async () => {
    await open("everyone")
    truth.set("chloe", "hannah")
    await chooseMe()
    await screen.findByRole("alertdialog")
    truth.set("chloe", "nathaniel")
    await aMoment()
    await tap("Move Chloe")
    await once(() => expect(screen.getByRole("alertdialog")).toHaveTextContent("Nathaniel Robles disciples Chloe now."))
    expect(truth.get("chloe")).toBe("nathaniel")
  })
})

describe("a leader who has gone on to another page", () => {
  it("still hears that somebody else was quicker", async () => {
    await open("everyone")
    truth.set("chloe", "hannah")
    const answer = server.instead
    let arrive = () => {}
    server.instead = async (request) => {
      if (request.method === "POST") await new Promise<void>((resolve) => (arrive = resolve))
      return answer(request)
    }
    await chooseMe()
    cleanup()
    arrive()
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Hannah disciples Chloe now" }]))
    expect(truth.get("chloe")).toBe("hannah")
  })
})

describe("Undo", () => {
  it("takes back a connection as if nothing had happened", async () => {
    await open("everyone")
    await chooseMe()
    await once(() => expect(toasts).toHaveLength(1))
    toasts[0].action!.onClick()
    await once(() => expect(truth.has("chloe")).toBe(false))
    expect(screen.getByRole("button", { name: "Choose a discipler for Chloe" })).toBeInTheDocument()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("leaves what another leader did after that, and says so", async () => {
    await open("everyone")
    await chooseMe()
    await once(() => expect(toasts).toHaveLength(1))
    truth.set("chloe", "hannah")
    toasts[0].action!.onClick()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "error", message: "Hannah disciples Chloe now", description: expect.stringContaining("Another leader changed it") }))
    expect(truth.get("chloe")).toBe("hannah")
    expect(screen.queryByRole("button", { name: "Choose a discipler for Chloe" })).not.toBeInTheDocument()
  })
})

describe("names people wrote", () => {
  // Bea wrote "Luis", and Luis wrote "Ate Andi": two questions about the same disciple.
  const luis = aPerson("Luis", "Peñaflor", { wrote: { discipler: "Ate Andi", disciples: null, prospects: null, lifelineLeader: null } })
  const bea = aPerson("Bea", "Santiago", { core: true, wrote: { discipler: null, disciples: "Luis", prospects: null, lifelineLeader: null } })
  const andrea = aPerson("Andrea", "Villanueva", { nickname: "Andi", core: true })
  const paolo = PEOPLE.find((one) => one.memberId === "paolo")!
  const data = { ...DATA, people: [luis, bea, andrea, paolo], links: [], lifelines: [] }
  const beas = () => screen.getByText('Bea wrote "Luis"').closest("li")!

  it("never undo another leader's yes, and the row says how it is", async () => {
    await open("names", data)
    truth.set("luis", "andrea")
    await userEvent.click(within(beas()).getByRole("button", { name: "Yes, connect Luis" }))
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Move Luis to Bea\?.*Andrea Villanueva disciples Luis now/)
    await tap("Leave it as it is")
    expect(truth.get("luis")).toBe("andrea")
    // Not "Connected", and nothing of this leader's to undo.
    expect(beas()).toHaveTextContent("Andi disciples them")
    expect(within(beas()).queryByRole("button")).not.toBeInTheDocument()
    expect(screen.getByText('Wrote "Ate Andi"').closest("li")).toHaveTextContent("Connected")
  })

  it("that moved someone, when the leader did want that, give them back with Undo", async () => {
    await open("names", data)
    truth.set("luis", "andrea")
    await userEvent.click(within(beas()).getByRole("button", { name: "Yes, connect Luis" }))
    await screen.findByRole("alertdialog")
    await aMoment()
    await tap("Move Luis")
    await once(() => expect(truth.get("luis")).toBe("bea"))
    expect(beas()).toHaveTextContent("Connected")
    await tap("Undo: Luis")
    await once(() => expect(truth.get("luis")).toBe("andrea"))
    expect(beas()).toHaveTextContent("Andi disciples them")
    expect(within(beas()).queryByRole("button")).not.toBeInTheDocument()
  })

  /** Hold back this leader's yes until it's let go. */
  function slowly() {
    const answer = server.instead
    let go: (reply: "no signal" | null) => void
    server.instead = async (request) => {
      const lost = request.method === "POST" && (await new Promise<"no signal" | null>((resolve) => (go = resolve)))
      return lost || answer(request)
    }
    return (reply: "no signal" | null = null) => go(reply)
  }

  it("take a yes and an Undo right after it one by one, and in that order", async () => {
    await open("names", data)
    const arrives = slowly()
    await userEvent.click(within(beas()).getByRole("button", { name: "Yes, connect Luis" }))
    await tap("Undo: Luis")
    // It shows at once. The server hears about it when it's done with the first.
    expect(within(beas()).getByRole("button", { name: "Yes, connect Luis" })).toBeInTheDocument()
    expect(server.saved.map(({ method }) => method)).toEqual(["POST"])
    arrives()
    await once(() => expect(server.saved.map(({ method }) => method)).toEqual(["POST", "DELETE"]))
    expect(truth.has("luis")).toBe(false)
    expect(within(beas()).getByRole("button", { name: "Yes, connect Luis" })).toBeInTheDocument()
  })

  it("are open again when the yes didn't get through, and there's nothing to undo then", async () => {
    await open("names", data)
    const arrives = slowly()
    await userEvent.click(within(beas()).getByRole("button", { name: "Yes, connect Luis" }))
    await tap("Undo: Luis")
    arrives("no signal")
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Luis" }]))
    expect(server.saved).toHaveLength(1)
    expect(within(beas()).getByRole("button", { name: "Yes, connect Luis" })).toBeInTheDocument()
  })
})

describe("a reply that got lost", () => {
  it("is one connection when it's tapped again", async () => {
    await open("everyone")
    const answer = server.instead
    let lost = 0
    server.instead = async (request) => {
      const reply = await answer(request)
      return request.method === "POST" && lost++ === 0 ? "no signal" : reply
    }
    await chooseMe()
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Chloe" }]))
    await chooseMe()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "success", message: "Chloe is your disciple now" }))
    expect(server.saved.map(({ body }) => body)).toEqual([server.saved[0].body, server.saved[0].body])
    // Undo knows that nobody had her before, although the first try had been saved.
    toasts.at(-1)!.action!.onClick()
    await once(() => expect(truth.has("chloe")).toBe(false))
  })
})
