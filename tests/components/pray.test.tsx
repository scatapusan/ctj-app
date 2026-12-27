// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
// Every tap here comes right after the last one, in the same spot. pray-double-taps.test.tsx has the real thing.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { Pray } from "@/components/public/pray/pray"
import { Toaster } from "@/components/ui/toaster"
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
  /** What it asked for. The address is always the same. */
  what: string
  body: Record<string, unknown>
}
/** What a phone sent, and the server behind it. */
const server = {
  wall: [] as WallPrayer[],
  mine: new Map<string, MyPrayer>(),
  sent: [] as Sent[],
  /** "off": nothing arrives. "deaf": it arrives, and the answer gets lost. */
  signal: "on" as "on" | "off" | "deaf",
  /** By a leader. What was read stays as it is. */
  read: [] as string[],
}
const sent = (what: string) => server.sent.filter((one) => one.what === what).map((one) => one.body)
/** "I prayed", and not after all. */
const taps = () => server.sent.flatMap(({ what, body: { id } }) => (what === "prayed" ? { id, takeBack: false } : what === "not after all" ? { id, takeBack: true } : []))

function answer({ what, body }: Sent): unknown {
  if (what === "wall") return { enabled: true, today: TODAY, prayers: server.wall }
  if (what === "write") {
    const { id, kind, words, audience } = body as unknown as MyPrayer
    server.mine.set(id, { id, kind, words, audience, day: TODAY, place: "waiting", reason: null, prayed: 0, updates: [] })
  }
  if (what === "take down") server.mine.delete(body.id as string)
  if (what === "mine") {
    return { today: TODAY, prayers: (body.keys as { id: string }[]).flatMap(({ id }) => server.mine.get(id) ?? []) }
  }
  return { ok: true }
}

beforeEach(() => {
  Object.assign(server, { wall: [], mine: new Map(), sent: [], signal: "on", read: [] })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("fetch", async (url: string, { method = "GET", body, credentials, referrerPolicy }: RequestInit = {}) => {
    // Nobody may be told who this phone remembers.
    // And nobody who reads our host's log may be told who was writing, and who only looked: not by the page it came from, or its size.
    expect([credentials, method, url, referrerPolicy]).toEqual(["omit", "POST", "/api/prayers", "no-referrer"])
    expect(new TextEncoder().encode(body as string).length % 4096).toBe(0)
    if (server.signal === "off") throw new TypeError("Failed to fetch")
    const { do: what, pad, ...rest } = JSON.parse(body as string)
    void pad
    const request = { what, body: rest }
    server.sent.push(request)
    if (what === "write" && server.read.includes(rest.id)) {
      return new Response(JSON.stringify({ error: "Something else was sent already.", code: "ANOTHER" }), { status: 409 })
    }
    const json = answer(request)
    if (server.signal === "deaf") throw new TypeError("Failed to fetch")
    return new Response(JSON.stringify(json))
  })
  window.scrollTo = vi.fn()
  Element.prototype.setPointerCapture = () => undefined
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
const openForm = async (name: "Ask for prayer" | "Thank God") => userEvent.click(await screen.findByRole("link", { name }))
const card = (words: string) => screen.getByText(words).closest("article")!
async function write(words: string) {
  await openForm("Ask for prayer")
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
    expect(taps()).toEqual([{ id, takeBack: false }, { id, takeBack: true }])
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
    await waitFor(() => expect(taps().map((one) => one.id)).toEqual([onWall(1).id, onWall(2).id]))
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
    await waitFor(() => expect(taps().map((one) => one.id)).toEqual([onWall(1).id, onWall(2).id]))
  })
})

describe("writing", () => {
  it("says who can see it before anything is sent, and sends no name", async () => {
    open()
    await openForm("Ask for prayer")
    expect(screen.getByText("Nobody can see who wrote it, not even the leaders.")).toBeInTheDocument()
    expect(screen.getByText("Please leave out other people's names.")).toBeInTheDocument()
    expect(screen.getByText(/Whoever uses this phone can find it under “Yours”/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: /Only the leaders/ }))
    await userEvent.type(screen.getByRole("textbox"), "For my exams")
    await press("Send")
    expect(await screen.findByText(/Our leaders will read it and pray. Nobody else will see it/)).toBeInTheDocument()
    const [body] = sent("write")
    expect(Object.keys(body).sort()).toEqual(["audience", "id", "key", "kind", "phone", "words"])
    expect(body).toMatchObject({ kind: "ask", audience: "leaders", words: "For my exams" })
  })

  it("doesn't go on asking for the number to come out once it's only for the leaders", async () => {
    open()
    await write("For my exam. Text me po 0917 555 0470")
    expect(await screen.findByText(/take out the phone number/)).toBeInTheDocument()
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true")
    await userEvent.click(screen.getByRole("radio", { name: /^Only the leaders/ }))
    expect(screen.queryByText(/take out the phone number/)).toBeNull()
    expect(screen.getByRole("textbox")).not.toHaveAttribute("aria-invalid")
    await press("Send")
    expect(await screen.findByText(/You left a way to reach you, so one of them can\./)).toBeInTheDocument()
    expect(sent("write")).toMatchObject([{ audience: "leaders", words: "For my exam. Text me po 0917 555 0470" }])
  })

  it("gives the counter a new number every day, so it can't tie anything together", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T04:00:00Z") })
    try {
      open()
      for (const words of ["One", "Two"]) {
        await write(words)
        await userEvent.click(await screen.findByRole("button", { name: "Done" }))
        await waitFor(() => screen.getByRole("link", { name: "Ask for prayer" }))
      }
      vi.setSystemTime(new Date("2026-12-27T04:00:00Z"))
      await write("Three")
      await screen.findByRole("button", { name: "Done" })
      const [one, two, three] = sent("write").map((body) => body.phone)
      expect(one).toBe(two)
      expect(three).not.toBe(one)
      // And every prayer has a key of its own.
      expect(new Set(sent("write").map((body) => body.key)).size).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  /** The phone needed the memory: the page is gone, and nothing of ours got to run. */
  function throwAway() {
    const kept = { ...window.sessionStorage }
    cleanup()
    for (const [key, value] of Object.entries(kept)) window.sessionStorage.setItem(key, value as string)
  }

  it("keeps the words through a lost page, and through no signal", async () => {
    server.signal = "off"
    open()
    await write("For my lola")
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal. Check your connection and try again. What you wrote is still here.")
    throwAway()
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

  it("leaves nothing for the next one on the same phone when they go back without sending, and can bring it back", async () => {
    render(<Toaster />)
    open([onWall(1)])
    await openForm("Ask for prayer")
    await userEvent.type(screen.getByRole("textbox"), "For my crush")
    await press("Back")
    expect(await screen.findByText("What you wrote isn't kept here")).toBeInTheDocument()
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain("crush")
    await press("Bring it back")
    expect(screen.getByRole("textbox")).toHaveValue("For my crush")
    await press("Back")
    await openForm("Ask for prayer")
    expect(screen.getByRole("textbox")).toHaveValue("")
  })

  it("goes without a word when it was something serious", async () => {
    render(<Toaster />)
    open([onWall(1)])
    await write("Sinasaktan ako ng kuya ko")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Before you send it")
    // One step back is what they wrote. It isn't in the address that there was anything serious.
    expect(window.location.search + window.location.hash).toBe("#ask")
    await press("Back")
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Sinasaktan ako ng kuya ko"))
    await press("Back")
    await userEvent.click(await screen.findByRole("link", { name: "Ask for prayer" }))
    expect(screen.getByRole("textbox")).toHaveValue("")
    expect(screen.queryByText(/isn't kept here/)).toBeNull()
  })

  it("finds the words again from the help, also with the phone's own Back, and is done with one tap after sending", async () => {
    open([onWall(1)])
    await write("My dad hits me")
    act(() => window.history.back())
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("My dad hits me"))
    await press("Send")
    await press("Back to what I wrote")
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("My dad hits me"))
    await press("Send")
    await press("Send it to the leaders too")
    await screen.findByText("Thank you for telling us.")
    await press("Done")
    expect(await screen.findByRole("heading", { level: 1, name: "Let's pray for each other" })).toBeInTheDocument()
  })

  it("is there again when the phone loads the page anew while they're writing, and our host isn't told", async () => {
    open([onWall(1)])
    await openForm("Ask for prayer")
    await userEvent.type(screen.getByRole("textbox"), "For my crush")
    expect(window.location.href).toMatch(/\/pray#ask$/)
    throwAway()
    open([onWall(1)])
    expect(await screen.findByRole("textbox")).toHaveValue("For my crush")
  })

  it("isn't there for whoever comes in by the wall, after a page that was lost", async () => {
    open([onWall(1)])
    await openForm("Ask for prayer")
    await userEvent.type(screen.getByRole("textbox"), "For my crush")
    throwAway()
    window.history.replaceState(null, "", "/pray")
    open([onWall(1)])
    await openForm("Ask for prayer")
    expect(screen.getByRole("textbox")).toHaveValue("")
  })

  it("only remembers something serious on the phone when they say so again", async () => {
    open([onWall(1)])
    await write("My dad hits me")
    const tick = screen.getByRole("checkbox", { name: /Remember it on this phone/ })
    expect(tick).not.toBeChecked()
    await press("Send it to the leaders too")
    expect(await screen.findByText("It isn't kept on this phone.")).toBeInTheDocument()
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain(sent("write")[0].id)
    await press("Done")
    await screen.findByRole("link", { name: "Ask for prayer" })
    expect(screen.queryByText(/Yours/)).toBeNull()

    await write("My dad hits me again")
    await userEvent.click(screen.getByRole("checkbox", { name: /Remember it on this phone/ }))
    expect(screen.getByRole("checkbox", { name: /Whoever else uses this phone can open it too/ })).toBeChecked()
    await press("Send it to the leaders too")
    expect(await screen.findByText(/It's on this phone, under “Yours”/)).toBeInTheDocument()
    await press("Done")
    expect(await screen.findByText("Written on this phone")).toBeInTheDocument()
  })

  it("has the way to the numbers on every page, whatever they write", async () => {
    open([onWall(1)])
    const row = () => screen.getByRole("button", { name: /Is someone hurting you, or do you want to hurt yourself\?/ })
    expect(row()).toBeInTheDocument()
    await openForm("Ask for prayer")
    await userEvent.type(screen.getByRole("textbox"), "Please pray for me tonight")
    await userEvent.click(row())
    const sheet = within(await screen.findByRole("dialog", { name: "Who you can call" }))
    expect(sheet.getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911")
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    // Nothing they typed is gone.
    expect(screen.getByRole("textbox")).toHaveValue("Please pray for me tonight")
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    expect(row()).toBeInTheDocument()
  })

  it("puts where to get help before anything that's wrong with the words, and lets a number through to the leaders", async () => {
    open([onWall(1)])
    await write("Gusto ko na pong mamatay. Please call me po 0917 555 0470")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Before you send it")
    expect(screen.getByRole("link", { name: "911" })).toBeInTheDocument()
    expect(screen.getByText(/You left a way to reach you\. Only our leaders will see it/)).toBeInTheDocument()
    // Not on the wall, though.
    await userEvent.click(screen.getByRole("checkbox", { name: /Put it on the wall too/ }))
    expect(screen.getByRole("alert")).toHaveTextContent("Please take out the phone number. Or take it off the wall, and it can go to the leaders as it is.")
    expect(screen.getByRole("button", { name: "Send it to the leaders too" })).toBeDisabled()
    await userEvent.click(screen.getByRole("checkbox", { name: /Put it on the wall too/ }))
    await press("Send it to the leaders too")
    expect(await screen.findByText(/they can reach you the way you wrote/)).toBeInTheDocument()
    expect(sent("write")).toMatchObject([{ audience: "leaders", words: "Gusto ko na pong mamatay. Please call me po 0917 555 0470" }])
  })

  it("has room for all of it when somebody tells the leaders what's happening to them", async () => {
    open([onWall(1)])
    await openForm("Ask for prayer")
    const long = `Sinasaktan po ako ng tito ko. ${"Hindi ko po alam ang gagawin ko. ".repeat(30)}`.trim()
    fireEvent.change(screen.getByRole("textbox"), { target: { value: long } })
    expect(screen.queryByText(/too many/)).toBeNull()
    await press("Send")
    await press("Send it to the leaders too")
    await screen.findByText("Thank you for telling us.")
    expect(sent("write")[0].words).toBe(long)
  })

  it("only tells the leaders something serious, unless they want everyone to pray", async () => {
    open()
    await write("My dad hits me")
    const wall = screen.getByRole("checkbox", { name: /Put it on the wall too/ })
    expect(wall).not.toBeChecked()
    expect(wall).toHaveAccessibleName(/Only our leaders will see it/)
    await press("Send it to the leaders too")
    await screen.findByText("Thank you for telling us.")
    await press("Done")

    await write("Please pray for the kids who are abused")
    await userEvent.click(screen.getByRole("checkbox", { name: /Put it on the wall too/ }))
    await press("Send it to the leaders too")
    await screen.findByText("Thank you for telling us.")
    expect(sent("write").map(({ audience }) => audience)).toEqual(["leaders", "everyone"])
  })

  it("is one prayer after a lost reply and a second try", async () => {
    server.signal = "deaf"
    open()
    await write("For my lola")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    const [first, second] = sent("write")
    expect([second.id, second.key]).toEqual([first.id, first.key])
    expect(server.mine.size).toBe(1)
  })

  it("is another one when the first got through after all and a leader has read it, and neither is lost", async () => {
    server.signal = "deaf"
    open()
    await write("For my lola")
    await screen.findByRole("alert")
    server.signal = "on"
    server.read = [...server.mine.keys()]
    await userEvent.clear(screen.getByRole("textbox"))
    await userEvent.type(screen.getByRole("textbox"), "For my lolo")
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    expect([...server.mine.values()].map((one) => one.words)).toEqual(["For my lola", "For my lolo"])
    await press("Done")
    expect(await screen.findByText("Written on this phone")).toBeInTheDocument()
  })

  it("can still be taken down by someone who gave up after a lost reply", async () => {
    server.signal = "deaf"
    open()
    await write("I shouldn't have")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Back")
    expect(await screen.findByText("Written on this phone")).toBeInTheDocument()
    await press(/Yours/)
    await press("Take it down")
    await press("Take it down", within(await screen.findByRole("alertdialog")))
    await waitFor(() => expect(server.mine.size).toBe(0))
    expect(screen.queryByText(/Written on this phone/)).toBeNull()
  })

  it("says nothing about one that never arrived", async () => {
    server.signal = "off"
    open()
    await write("Hello")
    await screen.findByRole("alert")
    server.signal = "on"
    await press("Back")
    await waitFor(() => expect(window.localStorage.getItem("ctj-prayers")).toBe("[]"))
    expect(screen.queryByText(/Written on this phone/)).toBeNull()
  })

  it("leaves nothing on the phone for whoever says no to that", async () => {
    open()
    await openForm("Thank God")
    await userEvent.type(screen.getByRole("textbox"), "I passed!")
    await userEvent.click(screen.getByRole("checkbox"))
    await press("Send")
    await screen.findByText("Thank you. It's sent.")
    expect(sent("write")).toMatchObject([{ kind: "thanks" }])
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain(sent("write")[0].id)
    await press("Done")
    expect(await screen.findByRole("heading", { name: "Let's pray for each other" })).toHaveFocus()
    expect(screen.queryByText(/Yours/)).toBeNull()
  })

  it("explains what can't be in one, and doesn't send it", async () => {
    open()
    await write("Text me at 0917 123 4567")
    expect(screen.getByText(/Please take out the phone number/)).toBeInTheDocument()
    expect(screen.getByRole("textbox")).toHaveFocus()
    expect(sent("write")).toEqual([])
  })

  it("shows where to get help first when it sounds serious, and it can still be sent", async () => {
    open([onWall(1)])
    await write("I want to die")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Before you send it")
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.getByRole("link", { name: "1553" })).toHaveAttribute("href", "tel:1553")
    expect(sent("write")).toEqual([])
    await press("Send it to the leaders too")
    expect(await screen.findByText("Thank you for telling us.")).toBeInTheDocument()
    // The numbers stay, and there's nothing else to do here first.
    expect(screen.getByRole("link", { name: "1383" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Pray for someone too" })).toBeNull()
    expect(sent("write")).toMatchObject([{ words: "I want to die" }])
  })

  it("doesn't for an exam that's killing them, and goes back to the words if they'd rather", async () => {
    open([onWall(1)])
    await write("My exam is killing me")
    expect(await screen.findByText("Thank you. It's sent.")).toBeInTheDocument()
    await press("Done")
    await screen.findByRole("link", { name: "Ask for prayer" })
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
    if (screen.queryByRole("button", { name: "Send it to the leaders too" })) {
      await userEvent.click(screen.getByRole("checkbox"))
      await press("Send it to the leaders too")
    }
    await userEvent.click(await screen.findByRole("button", { name: "Done" }))
    await screen.findByText("Written on this phone")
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
    await waitFor(() => expect(sent("mine").length).toBeGreaterThan(1))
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
    await waitFor(() => expect(sent("update")).toMatchObject([{ prayerId: id, words: "Thank you for praying!", answered: true }]))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await press("Add an update")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "He's home")
    await press("Send", within(screen.getByRole("dialog")))
    await waitFor(() => expect(sent("update")[1]).toMatchObject({ prayerId: id, words: "He's home", answered: false }))
  })

  it("doesn't promise an audience for news about one that's only for the leaders, or call it news", async () => {
    const id = await written({ place: "leaders", audience: "leaders" })
    render(<Toaster />)
    await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
    await press("Add an update")
    const sheet = await screen.findByRole("dialog")
    expect(sheet).toHaveTextContent("Our leaders would love to know. Nobody else will see it.")
    await userEvent.type(within(sheet).getByRole("textbox"), "He's home")
    const mine = server.mine.get(id)!
    server.mine.set(id, { ...mine, updates: [{ words: "He's home", answered: false, day: TODAY, place: "waiting" }] })
    await press("Send", within(sheet))
    expect(await screen.findByText("Our leaders will read it. Nobody else will.")).toBeInTheDocument()
    await screen.findByText("He's home")
    await press(/Yours/)
    // They wrote it themselves a second ago.
    expect(screen.queryByText("News")).toBeNull()
  })

  it("lets them leave a number for the leaders in an update, too", async () => {
    const id = await written({ place: "leaders", audience: "leaders" })
    await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
    await press("Add an update")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "Text me po 0917 555 0470")
    await press("Send", within(screen.getByRole("dialog")))
    await waitFor(() => expect(sent("update")).toMatchObject([{ prayerId: id, words: "Text me po 0917 555 0470", toLeaders: true }]))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("keeps the numbers up after an update that sounds serious", async () => {
    await written({ place: "wall" })
    await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
    await press("Add an update")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "Gusto ko na pong mamatay")
    await press("Send", within(screen.getByRole("dialog")))
    await press("Send it to the leaders too", within(screen.getByRole("dialog")))
    const sheet = await screen.findByRole("dialog", { name: "Thank you for telling us" })
    expect(within(sheet).getByRole("link", { name: "911" })).toBeInTheDocument()
    await press("Done", within(sheet))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  // The one they're afraid of may open "Yours" on the same phone.
  it("sends a serious update to the leaders by itself, and keeps nothing of it on the phone", async () => {
    const id = await written({ place: "wall" })
    const update = async (words: string) => {
      const add = screen.queryByRole("button", { name: "Add an update" })
      if (!add) await userEvent.click(await screen.findByRole("button", { name: /Yours/ }))
      await press("Add an update")
      await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), words)
      await press("Send", within(screen.getByRole("dialog")))
      expect(within(screen.getByRole("dialog")).getByRole("checkbox", { name: /Remember it on this phone/ })).not.toBeChecked()
      return within(screen.getByRole("dialog"))
    }
    const before = sent("write").length
    await press("Send it to the leaders too", await update("Sinasaktan na po ako ni papa"))
    expect(await screen.findByText("It isn't kept on this phone.")).toBeInTheDocument()
    expect(sent("update")).toEqual([])
    expect(sent("write").slice(before)).toMatchObject([{ kind: "ask", audience: "leaders", words: "Sinasaktan na po ako ni papa" }])
    expect(sent("write").at(-1)!.id).not.toBe(id)
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toMatch(new RegExp(`Sinasaktan|${sent("write").at(-1)!.id}`))
    await press("Done", within(screen.getByRole("dialog")))

    // Unless they want it there, or for everyone who prays with them.
    const again = await update("Sinaktan na naman po ako ni papa")
    await userEvent.click(again.getByRole("checkbox", { name: /Put it on the wall too/ }))
    expect(again.queryByRole("checkbox", { name: /Remember it/ })).toBeNull()
    expect(again.getByText(/Whoever uses this phone can find it under “Yours”/)).toBeInTheDocument()
    await press("Send it to the leaders too", again)
    expect(await screen.findByText(/It's on this phone, under “Yours”/)).toBeInTheDocument()
    expect(sent("update")).toMatchObject([{ prayerId: id, words: "Sinaktan na naman po ako ni papa" }])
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
    expect(sent("take down")).toEqual([])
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
    expect(taps()).toEqual([])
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
    expect(taps()).toEqual([{ id: onWall(2).id, takeBack: false }])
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
    expect(taps()).toHaveLength(1)
  })
})
