// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ConsoleProvider } from "@/components/admin/console"
import { AddLeaderSheet } from "@/components/admin/people/add-leader-sheet"

const HANNAH = { memberId: "hannah", name: "Hannah Pascual", nickname: null, age: 19, email: "hannah@example.com", leads: false, lastSeen: null }
const KYLA = { ...HANNAH, memberId: "kyla", name: "Kyla Pascual", age: 15, email: "kyla@example.com" }

let sent: Record<string, unknown>[]
let answers: { status: number; body: unknown }[]

beforeEach(() => {
  sent = []
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/me") return new Response(JSON.stringify({ authenticated: true }))
    sent.push(JSON.parse(String(init!.body)))
    const { status, body } = answers.shift()!
    return new Response(JSON.stringify(body), { status })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const tap = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }))
async function type(email: string, first = "", last = "") {
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "admin@example.com", role: "admin" }}>
      <AddLeaderSheet open onClose={() => {}} onAdded={() => {}} />
    </ConsoleProvider>,
  )
  await userEvent.type(screen.getByLabelText("Email"), email)
  if (first) await userEvent.type(screen.getByLabelText("First name"), first)
  if (last) await userEvent.type(screen.getByLabelText("Last name"), last)
  await tap("Add leader")
}

describe("adding a leader who may be on file already", () => {
  it("asks whether it's them, then which email is right, before anything is saved", async () => {
    answers = [
      { status: 409, body: { code: "MAYBE_SAME", people: [HANNAH, KYLA] } },
      { status: 200, body: { ok: true, email: "hannah.p@gmail.com", pin: null } },
    ]
    await type("hannah.p@gmail.com", "Hannah", "Pascual")
    await tap("That's them: Hannah Pascual")
    expect(screen.getByRole("alert")).toHaveTextContent("Give Hannah Pascual core access?")
    expect(screen.getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).checked)).toEqual([])

    // The email is asked, not assumed: without an answer nothing goes out.
    await tap("Give them access")
    expect(sent).toHaveLength(1)
    expect(screen.getByRole("radio", { name: /hannah@example.com/ })).toHaveFocus()

    await userEvent.click(screen.getByRole("radio", { name: /hannah.p@gmail.com/ }))
    await tap("Give them access")
    expect(sent[1]).toMatchObject({ memberId: "hannah", confirm: true, changeEmail: true })
    expect(await screen.findByText(/with hannah.p@gmail.com/)).toBeInTheDocument()
  })

  it("says what happens to their PIN: a new one, unless they lead already", async () => {
    for (const [leads, words] of [[false, /They get a new PIN\..+If they had a PIN for their own page, it stops working\./], [true, /They keep the PIN they have\.$/]] as const) {
      answers = [{ status: 409, body: { code: "EXISTS", person: { ...HANNAH, leads } } }]
      await type("hannah@example.com")
      expect(screen.getByText(words)).toBeInTheDocument()
      cleanup()
    }
  })

  it("says when the person picked from the list is under 18", async () => {
    answers = [{ status: 409, body: { code: "MAYBE_SAME", people: [HANNAH, KYLA] } }]
    await type("kyla.p@gmail.com", "Kyla", "Pascual")
    await tap("That's them: Kyla Pascual")
    expect(screen.getByText(/Kyla Pascual is 15, under 18/)).toBeInTheDocument()
  })

  it("says so by email too, or that there's no birthday to tell by", async () => {
    answers = [{ status: 409, body: { code: "EXISTS", person: KYLA } }]
    await type("kyla@example.com")
    expect(screen.getByRole("alert")).toHaveTextContent("That email belongs to Kyla Pascual, who is 15. Give them core access?")
    expect(screen.getByText(/Kyla Pascual is 15, under 18/)).toBeInTheDocument()
    cleanup()
    answers = [{ status: 409, body: { code: "EXISTS", person: { ...KYLA, age: null } } }]
    await type("kyla@example.com")
    expect(screen.getByRole("alert")).toHaveTextContent("who has no birthday on file")
    expect(screen.getByText(/may be under 18/)).toBeInTheDocument()
  })

  it("adds someone new when it isn't any of them", async () => {
    answers = [
      { status: 409, body: { code: "MAYBE_SAME", people: [HANNAH] } },
      { status: 200, body: { ok: true, email: "other@gmail.com", pin: "482913" } },
    ]
    await type("other@gmail.com", "Hannah", "Pascual")
    await tap("No, someone new")
    expect(sent[1]).toMatchObject({ sure: true, firstName: "Hannah" })
    expect(sent[1]).not.toHaveProperty("memberId")
    expect(await screen.findByText("482913")).toBeInTheDocument()
  })
})
