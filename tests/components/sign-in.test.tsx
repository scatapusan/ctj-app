// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { SignIn } from "@/components/admin/login/sign-in"
import { SENT_COOKIE, type CodeSent } from "@/lib/code-sent"

/** What a leader sees on the way in, on a phone that keeps losing its place. */
let sent: { method: string; url: string; body: Record<string, unknown> }[]
let answer: (method: string, body: Record<string, unknown>) => { status: number; body: unknown } | "no signal"
let wentTo: ReturnType<typeof vi.fn>

const OK = { status: 200, body: { ok: true } }
const WRONG = { status: 401, body: { error: "That's not it. Check the newest email." } }
const LAST = { status: 410, body: { error: "That's not it, and it was the last try. Ask for a new code.", code: "NEW_CODE" } }

beforeEach(() => {
  sent = []
  answer = () => OK
  wentTo = vi.fn()
  vi.stubGlobal("location", { ...window.location, replace: wentTo })
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const request = { method: init.method!, url, body: JSON.parse(String(init.body)) }
    sent.push(request)
    const reply = answer(request.method, request.body)
    if (reply === "no signal") throw new TypeError("Failed to fetch")
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.cookie = `${SENT_COOKIE}=; path=/; max-age=0`
})

const show = ({ codes = true, waiting = null as CodeSent | null, ended = false } = {}) =>
  render(<SignIn next="/admin/checkin?event=1" ended={ended} codes={codes} waiting={waiting} />)
const tap = (name: string) => userEvent.click(screen.getByRole("button", { name }))
const box = () => screen.getByLabelText<HTMLInputElement>("6-digit code")
const typed = () => sent.filter(({ method }) => method === "PUT").map(({ body }) => body.code)
async function askFor(email: string) {
  await userEvent.type(screen.getByLabelText("Email"), email)
  await tap("Email me a code")
}

describe("with a code", () => {
  it("asks for the email, then takes the code, and goes where they were going by itself", async () => {
    show()
    await askFor("Paolo@Example.com")
    expect(sent).toEqual([{ method: "POST", url: "/api/admin/login/code", body: { email: "paolo@example.com" } }])
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Check your email")
    expect(screen.getByText(/We sent a code to/)).toHaveTextContent("We sent a code to paolo@example.com. It works for 10 minutes.")
    expect(box()).toHaveFocus()
    expect(box()).toHaveAccessibleDescription(/We sent a code to paolo@example.com/)
    expect([box().autocomplete, box().inputMode]).toEqual(["one-time-code", "numeric"])

    await userEvent.type(box(), "48291")
    expect(typed()).toEqual([])
    await userEvent.type(box(), "3{Enter}")
    expect(typed()).toEqual(["482913"])
    expect(wentTo.mock.calls).toEqual([["/admin/checkin?event=1"]])
  })

  it.each([["482 913"], ["482913 is your CTJ Marikina code"]])("takes a pasted %j", async (pasted) => {
    show({ waiting: { email: "paolo@example.com", wait: 0 } })
    await userEvent.click(box())
    await userEvent.paste(pasted)
    expect(typed()).toEqual(["482913"])
  })

  it("says that it's wrong, ready to type over", async () => {
    answer = (_, { code }) => (code === "482913" ? OK : WRONG)
    show({ waiting: { email: "paolo@example.com", wait: 0 } })
    await userEvent.type(box(), "111111")
    const message = await screen.findByText("That's not it. Check the newest email.")
    expect(message.closest("[aria-live=assertive]")).not.toBeNull()
    expect(box()).toHaveFocus()
    expect([box().selectionStart, box().selectionEnd]).toEqual([0, 6])

    // Typing over it, and the message is gone with the first digit.
    await userEvent.keyboard("4")
    expect(screen.queryByText(/That's not it/)).toBeNull()
    await userEvent.keyboard("82913")
    await waitFor(() => expect(wentTo).toHaveBeenCalled())
    expect(typed()).toEqual(["111111", "482913"])
  })

  it("offers a new one when there are no tries left, and nothing else", async () => {
    answer = (method) => (method === "PUT" ? LAST : OK)
    show({ waiting: { email: "paolo@example.com", wait: 20 } })
    await userEvent.type(box(), "111111")
    expect(await screen.findByRole("alert")).toHaveTextContent("Ask for a new code.")
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull()

    await tap("Email me a new code")
    expect(sent.at(-1)).toMatchObject({ method: "POST", body: { email: "paolo@example.com" } })
    expect(box()).toHaveValue("")
    expect(box()).toHaveFocus()
    expect(screen.getByRole("status")).toHaveTextContent("Sent. Only the new one works now.")
  })

  it("keeps the code when the signal drops, for the button to send again", async () => {
    answer = () => "no signal"
    show({ waiting: { email: "paolo@example.com", wait: 0 } })
    await userEvent.type(box(), "482913")
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal. Check your connection and try again.")
    expect(box()).toHaveValue("482913")
    answer = () => OK
    await tap("Sign in")
    expect(typed()).toEqual(["482913", "482913"])
    expect(wentTo).toHaveBeenCalledOnce()
  })

  it("lets them send another after half a minute", async () => {
    vi.useFakeTimers()
    show({ waiting: { email: "paolo@example.com", wait: 30 } })
    expect(screen.getByRole("button", { name: "Send another in 30s" })).toBeDisabled()
    for (let second = 0; second < 30; second++) await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(screen.getByRole("button", { name: "Send another" })).toBeEnabled()
  })

  it("says what's wrong with an email before sending it anywhere", async () => {
    show()
    await tap("Email me a code")
    expect(screen.getByText("Type your email.")).toBeInTheDocument()
    await askFor("paolo@example")
    expect(screen.getByText("Check the email address.")).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveFocus()
    expect(sent).toEqual([])
  })
})

describe("coming back from the email app to a page that was thrown away", () => {
  it("is back at the box, with the same email", async () => {
    show({ waiting: { email: "paolo@example.com", wait: 0 } })
    expect(screen.getByText(/We sent a code to/)).toHaveTextContent("paolo@example.com")
    await userEvent.type(box(), "482913")
    expect(wentTo).toHaveBeenCalled()
  })

  it("lets them fix a mistyped email, and doesn't bring the old one back next time", async () => {
    document.cookie = `${SENT_COOKIE}=1766700000 pablo@example.com; path=/admin`
    show({ waiting: { email: "pablo@example.com", wait: 0 } })
    await tap("Another email")
    expect(screen.getByLabelText("Email")).toHaveValue("pablo@example.com")
    expect(screen.getByLabelText("Email")).toHaveFocus()
    expect(document.cookie).not.toContain(SENT_COOKIE)
  })
})

describe("with a PIN", () => {
  it("is one tap away when no email goes out, with the address filled in", async () => {
    answer = (method) => (method === "POST" ? { status: 503, body: { error: "We can't send emails right now. Use your PIN, or ask an admin." } } : OK)
    show()
    await askFor("paolo@example.com")
    expect(screen.getByRole("alert")).toHaveTextContent("We can't send emails right now. Use your PIN, or ask an admin.")
    answer = () => OK
    await tap("Use my PIN instead")
    expect(screen.getByLabelText("Email")).toHaveValue("paolo@example.com")
    expect(screen.getByLabelText("PIN")).toHaveFocus()
    await userEvent.type(screen.getByLabelText("PIN"), "1357")
    await tap("Sign in")
    expect(sent.at(-1)).toEqual({ method: "POST", url: "/api/admin/login", body: { email: "paolo@example.com", pin: "1357" } })
    expect(wentTo).toHaveBeenCalledWith("/admin/checkin?event=1")
  })

  it("goes back to the box when the email turns up after all", async () => {
    show({ waiting: { email: "paolo@example.com", wait: 0 } })
    await tap("My PIN instead")
    expect(screen.getByLabelText("Email")).toHaveValue("paolo@example.com")
    await tap("Type the code instead")
    expect(box()).toBeInTheDocument()
    expect(sent).toEqual([])
  })

  it("is all there is where email isn't set up, and codes aren't mentioned", () => {
    show({ codes: false, ended: true })
    expect(screen.getByLabelText("PIN")).toBeInTheDocument()
    expect(document.body).toHaveFocus()
    expect(screen.getByText(/Forgot your PIN, or never had one\?/).parentElement).toHaveTextContent("Ask an admin to set it for you.")
    expect(screen.getByText("Your sign-in ended. Sign in again to carry on.")).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/code/i)
  })
})
