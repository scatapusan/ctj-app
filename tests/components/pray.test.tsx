// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
// Every tap here comes right after the last one, in the same spot. pray-double-taps.test.tsx has the real thing.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { Pray } from "@/components/public/pray/pray"
import { heardBack } from "@/lib/signal"
import type { MyPrayer, WallPrayer } from "@/lib/prayer-types"

const TODAY = "2026-12-26"
const VERSES = {
  toBegin: { words: "Cast all your anxiety on Him.", reference: "1 Peter 5:7" },
  toEnd: { words: "Carry one another's burdens.", reference: "Galatians 6:2" },
}
const onWall = (n: number, more: Partial<WallPrayer> = {}): WallPrayer => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, kind: "ask", words: `Prayer ${n}`, day: "2026-12-25", fromLeaders: false, updates: [], ...more,
})

interface Sent {
  method: string
  url: string
  body: Record<string, unknown>
}
/** What a phone sent, and the server behind it. */
const server = {
  wall: [] as WallPrayer[],
  mine: new Map<string, MyPrayer>(),
  sent: [] as Sent[],
  /** "off": nothing arrives. "deaf": it arrives, and the answer gets lost. */
  signal: "on" as "on" | "off" | "deaf",
}
const sentTo = (url: string, method = "POST") => server.sent.filter((one) => one.url === url && one.method === method).map((one) => one.body)

function answer({ method, url, body }: Sent): unknown {
  if (url === "/api/prayers" && method === "GET") return { enabled: true, today: TODAY, prayers: server.wall }
  if (url === "/api/prayers" && method === "POST") {
    const { id, kind, words, audience } = body as unknown as MyPrayer
    server.mine.set(id, { id, kind, words, audience, day: TODAY, place: "waiting", reason: null, prayed: 0, updates: [] })
  }
  if (url === "/api/prayers" && method === "DELETE") server.mine.delete(body.id as string)
  if (url === "/api/prayers/mine") {
    return { today: TODAY, prayers: (body.keys as { id: string }[]).flatMap(({ id }) => server.mine.get(id) ?? []) }
  }
  return { ok: true }
}

beforeEach(() => {
  Object.assign(server, { wall: [], mine: new Map(), sent: [], signal: "on" })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("fetch", async (url: string, { method = "GET", body, credentials }: RequestInit = {}) => {
    // Nobody may be told who this phone remembers.
    expect(credentials, `${method} ${url}`).toBe("omit")
    if (server.signal === "off") throw new TypeError("Failed to fetch")
    const request = { method, url, body: body ? JSON.parse(body as string) : {} }
    server.sent.push(request)
    const json = answer(request)
    if (server.signal === "deaf") throw new TypeError("Failed to fetch")
    return new Response(JSON.stringify(json))
  })
  window.scrollTo = vi.fn()
  window.history.replaceState(null, "", "/pray")
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
  heardBack(true)
})

const open = (wall: WallPrayer[] = []) => {
  server.wall = wall
  return render(<Pray first={{ enabled: true, today: TODAY, prayers: wall }} verses={VERSES} />)
}
const press = (name: string | RegExp, inside: { getByRole: typeof screen.getByRole } = screen) => userEvent.click(inside.getByRole("button", { name }))
const card = (words: string) => screen.getByText(words).closest("article")!
async function write(words: string) {
  await press("Ask for prayer")
  await userEvent.type(screen.getByRole("textbox"), words)
  await press("Send")
}

describe("the wall", () => {
  it("reads like something people said, with no number anywhere", () => {
    open([
      onWall(1, { words: "For the retreat", fromLeaders: true }),
      onWall(2, { words: "For my dad's job", day: "2026-12-14", updates: [{ words: "He starts on Monday!", answered: true, day: "2026-12-24" }] }),
      onWall(3, { words: "I passed!", kind: "thanks" }),
    ])
    expect(within(card("For the retreat")).getByText("From the leaders")).toBeInTheDocument()
    expect(card("For my dad's job")).toHaveTextContent("God answeredFor my dad's job2 days agoHe starts on Monday!12 days ago")
    expect(within(card("I passed!")).getByText("Thanking God")).toBeInTheDocument()
    // What there is to do about good news is to be glad with them.
    expect(screen.getAllByRole("button", { name: /^I / }).map((one) => one.textContent)).toEqual(["I prayed", "I thanked God too", "I thanked God too"])
    expect(document.body.textContent).not.toMatch(/\d+ (people|person)/)
  })

  it("makes someone want to be the first", async () => {
    open()
    expect(screen.getByText("The wall is still empty")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Pray through them/ })).toBeNull()
    await press("Something good that happened")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("What do you want to thank God for?")
  })

  it("that didn't load isn't an empty one", async () => {
    render(<Pray first={null} verses={VERSES} />)
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the prayers.")
    expect(screen.queryByText(/still empty/)).toBeNull()
    server.wall = [onWall(1)]
    await press("Try again")
    expect(await screen.findByText("Prayer 1")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("remembers who was prayed for on this phone, and one more tap takes it back", async () => {
    const { unmount } = open([onWall(1), onWall(2)])
    const prayed = () => within(card("Prayer 1")).getByRole("button", { name: "I prayed" })
    await userEvent.click(prayed())
    expect(prayed()).toHaveAttribute("aria-pressed", "true")
    unmount()
    open([onWall(1), onWall(2)])
    expect(prayed()).toHaveAttribute("aria-pressed", "true")
    expect(within(card("Prayer 2")).getByRole("button")).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(prayed())
    expect(prayed()).toHaveAttribute("aria-pressed", "false")
    const { id } = onWall(1)
    expect(sentTo("/api/prayers/prayed")).toEqual([{ id, takeBack: false }, { id, takeBack: true }])
  })

  it("tells whoever prayed that God answered, and they're still one person when they thank Him", async () => {
    open([onWall(1), onWall(2)])
    await userEvent.click(within(card("Prayer 1")).getByRole("button", { name: "I prayed" }))
    cleanup()
    const updates = [{ words: "She's home!", answered: true, day: TODAY }]
    open([onWall(1, { updates }), onWall(2, { updates })])
    expect(card("Prayer 1")).toHaveTextContent("You prayed for this.")
    expect(card("Prayer 2")).not.toHaveTextContent("You prayed for this.")
    const thank = (words: string) => within(card(words)).getByRole("button", { name: "I thanked God too" })
    expect(thank("Prayer 1")).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(thank("Prayer 1"))
    expect(thank("Prayer 1")).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(thank("Prayer 2"))
    await waitFor(() => expect(sentTo("/api/prayers/prayed").map((one) => one.id)).toEqual([onWall(1).id, onWall(2).id]))
  })

  it("isn't all drawn at once when there's a lot on it", async () => {
    open(Array.from({ length: 45 }, (_, i) => onWall(1, { id: `id ${i}`, words: `Prayer ${i}` })))
    expect(screen.getAllByRole("article")).toHaveLength(20)
    await press("Show more")
    await press("Show more")
    expect(screen.getAllByRole("article")).toHaveLength(45)
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull()
  })

  it("keeps a tap without signal, and tells the server later", async () => {
    server.signal = "off"
    open([onWall(1), onWall(2)])
    await userEvent.click(within(card("Prayer 1")).getByRole("button"))
    await userEvent.click(within(card("Prayer 2")).getByRole("button"))
    expect(within(card("Prayer 1")).getByRole("button")).toHaveAttribute("aria-pressed", "true")
    expect(server.sent).toEqual([])
    server.signal = "on"
    act(() => void window.dispatchEvent(new Event("online")))
    await waitFor(() => expect(sentTo("/api/prayers/prayed").map((one) => one.id)).toEqual([onWall(1).id, onWall(2).id]))
  })
})

describe("writing", () => {
  it("says who can see it before anything is sent, and sends no name", async () => {
    open()
    await press("Ask for prayer")
    expect(screen.getByText("Nobody can see who wrote it, not even the leaders.")).toBeInTheDocument()
    expect(screen.getByText("Please leave out other people's names.")).toBeInTheDocument()
    expect(screen.getByText(/Whoever uses this phone can find it under “Yours”/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: /Only the leaders/ }))
    await userEvent.type(screen.getByRole("textbox"), "For my exams")
    await press("Send")
    expect(await screen.findByText(/Our leaders will read it and pray. Nobody else will see it/)).toBeInTheDocument()
    const [body] = sentTo("/api/prayers")
    expect(Object.keys(body).sort()).toEqual(["audience", "id", "key", "kind", "phone", "words"])
    expect(body).toMatchObject({ kind: "ask", audience: "leaders", words: "For my exams" })
  })

  it("gives the counter a new number every day, so it can't tie anything together", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T04:00:00Z") })
    try {
      open()
      for (const words of ["One", "Two"]) {
        await write(words)
        await userEvent.click(await screen.findByRole("button", { name: "Done" }))
        await waitFor(() => screen.getByRole("button", { name: "Ask for prayer" }))
      }
      vi.setSystemTime(new Date("2026-12-27T04:00:00Z"))
      await write("Three")
      await screen.findByRole("button", { name: "Done" })
      const [one, two, three] = sentTo("/api/prayers").map((body) => body.phone)
      expect(one).toBe(two)
      expect(three).not.toBe(one)
      // And every prayer has a key of its own.
      expect(new Set(sentTo("/api/prayers").map((body) => body.key)).size).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps the words through a lost page, and through no signal", async () => {
    server.signal = "off"
    const { unmount } = open()
    await write("For my lola")
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal. Check your connection and try again. What you wrote is still here.")
    unmount()
    server.signal = "on"
    open()
    expect(screen.getByRole("textbox")).toHaveValue("For my lola")
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    // The next one starts empty.
    cleanup()
    open()
    expect(screen.getByRole("textbox")).toHaveValue("")
  })

  it("is one prayer after a lost reply and a second try", async () => {
    server.signal = "deaf"
    open()
    await write("For my lola")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    const [first, second] = sentTo("/api/prayers")
    expect([second.id, second.key]).toEqual([first.id, first.key])
    expect(server.mine.size).toBe(1)
  })

  it("can still be taken down by someone who gave up after a lost reply", async () => {
    server.signal = "deaf"
    open()
    await write("I shouldn't have")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Back")
    expect(await screen.findByText("1 written on this phone")).toBeInTheDocument()
    await press(/Yours/)
    await press("Take it down")
    await press("Take it down", within(await screen.findByRole("alertdialog")))
    await waitFor(() => expect(server.mine.size).toBe(0))
    expect(screen.queryByText(/written on this phone/)).toBeNull()
  })

  it("says nothing about one that never arrived", async () => {
    server.signal = "off"
    open()
    await write("Hello")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Back")
    await waitFor(() => expect(sentTo("/api/prayers/mine")).toHaveLength(1))
    expect(screen.queryByText(/written on this phone/)).toBeNull()
    expect(window.localStorage.getItem("ctj-prayers")).toBe("[]")
  })

  it("leaves nothing on the phone for whoever says no to that", async () => {
    open()
    await press("Thank God")
    await userEvent.type(screen.getByRole("textbox"), "I passed!")
    await userEvent.click(screen.getByRole("checkbox"))
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    expect(sentTo("/api/prayers")).toMatchObject([{ kind: "thanks" }])
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain(sentTo("/api/prayers")[0].id)
    await press("Done")
    expect(await screen.findByRole("heading", { name: "Let's pray for each other" })).toHaveFocus()
    expect(screen.queryByText(/Yours/)).toBeNull()
  })

  it("explains what can't be in one, and doesn't send it", async () => {
    open()
    await write("Text me at 0917 123 4567")
    expect(screen.getByText(/Please take out the phone number/)).toBeInTheDocument()
    expect(screen.getByRole("textbox")).toHaveFocus()
    expect(server.sent).toEqual([])
  })

  it("shows where to get help first when it sounds serious, and it can still be sent", async () => {
    open([onWall(1)])
    await write("I want to die")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Before you send it")
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.getByRole("link", { name: "1553" })).toHaveAttribute("href", "tel:1553")
    expect(sentTo("/api/prayers")).toEqual([])
    await press("Send it to the leaders too")
    expect(await screen.findByText("Thank you for telling us.")).toBeInTheDocument()
    // The numbers stay, and there's nothing else to do here first.
    expect(screen.getByRole("link", { name: "1383" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Pray for someone too" })).toBeNull()
    expect(sentTo("/api/prayers")).toMatchObject([{ words: "I want to die" }])
  })

  it("doesn't for an exam that's killing them, and goes back to the words if they'd rather", async () => {
    open([onWall(1)])
    await write("My exam is killing me")
    expect(await screen.findByText("Thank you. It's sent.")).toBeInTheDocument()
    await press("Done")
    await screen.findByRole("button", { name: "Ask for prayer" })
    await write("My dad hits me")
    await press("Back to what I wrote")
    expect(screen.getByRole("textbox")).toHaveValue("My dad hits me")
  })
})

describe("yours", () => {
  /** Written here before, and since then a leader has read it. */
  async function written(more: Partial<MyPrayer>, words = "For my papa") {
    open([onWall(1)])
    await write(words)
    if (screen.queryByRole("button", { name: "Send it to the leaders too" })) await press("Send it to the leaders too")
    await userEvent.click(await screen.findByRole("button", { name: "Done" }))
    await screen.findByText("1 written on this phone")
    cleanup()
    const [id] = server.mine.keys()
    Object.assign(server.mine.get(id)!, more)
    server.sent = []
    open([onWall(1)])
    return id
  }

  it("is folded, and says no more than that there's news", async () => {
    await written({ place: "wall", prayed: 9 })
    expect(await screen.findByText("News")).toBeInTheDocument()
    expect(screen.queryByText("For my papa")).toBeNull()
    expect(document.body.textContent).not.toContain("9 people")

    await press(/Yours/)
    expect(screen.getByText("For my papa")).toBeInTheDocument()
    expect(screen.getByText("It's on the wall.")).toBeInTheDocument()
    expect(screen.getByText("9 people prayed for this.")).toBeInTheDocument()
    // Folded again, it isn't news anymore.
    await press(/Yours/)
    expect(screen.queryByText("News")).toBeNull()
    cleanup()
    open([onWall(1)])
    await waitFor(() => expect(sentTo("/api/prayers/mine").length).toBeGreaterThan(1))
    expect(screen.queryByText("News")).toBeNull()
  })

  it.each([
    [{ place: "waiting" }, "A leader will read it soon. Then it goes on the wall."],
    [{ place: "waiting", audience: "leaders" }, "A leader will read it soon. Nobody else will see it."],
    [{ place: "wall", reason: "names" }, "It's on the wall. A leader took out a name first."],
    [{ place: "leaders", reason: "names" }, "The leaders are praying for this. It isn't on the wall, because it names someone."],
    [{ place: "leaders" }, "The leaders are praying for this. They kept it off the wall, because it's private."],
    [{ place: "leaders", audience: "leaders" }, "The leaders are praying for this. Nobody else can see it."],
  ] as [Partial<MyPrayer>, string][])("says kindly where it is: %o", async (more, words) => {
    await written(more)
    await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
    expect(await screen.findByText(words)).toBeInTheDocument()
  })

  it("shows where to get help once a leader has said that it's serious", async () => {
    await written({ place: "leaders", reason: "help" })
    expect(await screen.findByText("News")).toBeInTheDocument()
    await press(/Yours/)
    expect(screen.getByText("The leaders read this, and they care about you.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911")
  })

  it("takes an update, or that God answered, with something to say already there", async () => {
    const id = await written({ place: "wall" })
    await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
    await press("God answered")
    const box = within(await screen.findByRole("dialog")).getByRole("textbox")
    expect(box).toHaveValue("Thank you for praying!")
    await press("Send", within(screen.getByRole("dialog")))
    await waitFor(() => expect(sentTo("/api/prayers/updates")).toMatchObject([{ prayerId: id, words: "Thank you for praying!", answered: true }]))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await press("Add an update")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "He's home")
    await press("Send", within(screen.getByRole("dialog")))
    await waitFor(() => expect(sentTo("/api/prayers/updates")[1]).toMatchObject({ prayerId: id, words: "He's home", answered: false }))
  })

  it("says when one isn't there anymore, and forgets all of them when asked", async () => {
    server.mine.delete(await written({ place: "wall" }))
    cleanup()
    open([onWall(1)])
    await press(/Yours/)
    expect(await screen.findByText(/isn't here anymore. Prayers go away after 30 days/)).toBeInTheDocument()
    await press("Forget them on this phone")
    await press("Forget them", within(await screen.findByRole("alertdialog")))
    await waitFor(() => expect(screen.queryByText(/Yours/)).toBeNull())
    expect(window.localStorage.getItem("ctj-prayers")).toBe("[]")
    expect(sentTo("/api/prayers", "DELETE")).toEqual([])
  })

  it("doesn't think they're gone when it couldn't look", async () => {
    await written({ place: "wall" })
    cleanup()
    server.signal = "off"
    open([onWall(1)])
    await press(/Yours/)
    expect(await screen.findByText(/No signal/, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByText(/isn't here anymore/)).toBeNull()
  })

  it("doesn't count their own tap as somebody praying for them", async () => {
    const id = await written({ place: "wall" })
    cleanup()
    open([{ ...onWall(2), id, words: "For my papa" }])
    await userEvent.click(within(card("For my papa")).getByRole("button", { name: "I prayed" }))
    expect(within(card("For my papa")).getByRole("button", { name: "I prayed" })).toHaveAttribute("aria-pressed", "true")
    expect(sentTo("/api/prayers/prayed")).toEqual([])
  })
})

describe("praying through them", () => {
  let now = 0
  beforeEach(() => {
    now = 10_000
    vi.spyOn(performance, "now").mockImplementation(() => now)
  })
  afterEach(() => void vi.restoreAllMocks())
  const tap = async (name: string) => {
    now += 1000
    await press(name)
  }
  const showing = () => screen.getByRole("main").textContent

  it("goes one at a time, the ones this phone hasn't prayed for first", async () => {
    window.localStorage.setItem("ctj-prayed", JSON.stringify([onWall(1).id]))
    open([onWall(1), onWall(2), onWall(3, { kind: "thanks" })])
    await tap("Pray through themOne at a time, alone or together")
    expect(screen.getByText("1 of 3")).toBeInTheDocument()
    expect(showing()).toContain("Prayer 2")
    await tap("I prayed")
    expect(showing()).toContain("Prayer 3")
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    // Only looking at it doesn't count.
    await tap("Next")
    expect(showing()).toContain("You prayed for this already")
    expect(screen.queryByRole("button", { name: "I prayed" })).toBeNull()
    await tap("Next")
    expect(showing()).toContain("Amen.")
    expect(sentTo("/api/prayers/prayed")).toEqual([{ id: onWall(2).id, takeBack: false }])
  })

  it("stays where they were after a lost page, and closes back to the wall", async () => {
    const wall = [onWall(1), onWall(2), onWall(3)]
    const { unmount } = open(wall)
    await tap("Pray through themOne at a time, alone or together")
    await tap("I prayed")
    expect(showing()).toContain("Prayer 2")
    unmount()
    open(wall)
    expect(await screen.findByText("2 of 3")).toBeInTheDocument()
    expect(showing()).toContain("Prayer 2")
    now += 1000
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(await screen.findByRole("heading", { name: "Let's pray for each other" })).toBeInTheDocument()
  })

  it("doesn't skip one on a double tap", async () => {
    open([onWall(1), onWall(2), onWall(3)])
    await tap("Pray through themOne at a time, alone or together")
    await tap("I prayed")
    await press("I prayed")
    expect(showing()).toContain("Prayer 2")
    expect(sentTo("/api/prayers/prayed")).toHaveLength(1)
  })
})
