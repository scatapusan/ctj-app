// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ChangePinSheet } from "@/components/admin/change-pin-sheet"
import { ConsoleProvider, useConsole } from "@/components/admin/console"
import { AddLeaderSheet } from "@/components/admin/people/add-leader-sheet"
import { EmailCodes } from "@/components/admin/tools/email-codes"
import { AskPin } from "@/components/public/me/ask-pin"
import { SENT_COOKIE } from "@/lib/code-sent"
import type { Proof } from "@/lib/sign-in-code"

/** A code instead of a PIN, for a leader who is signed in already. */
const PAOLO = "paolo@example.com"
const MY_CODE = "/api/admin/confirm-pin/code"
const WITH_CODES: Proof = { codes: true, hasPin: true, mayChoosePin: false }

let sent: { method: string; url: string; body: unknown }[]
let answer: (request: { method: string; url: string; body: unknown }) => { status?: number; body: unknown }

beforeEach(() => {
  sent = []
  answer = () => ({ body: { ok: true } })
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/me") return new Response(JSON.stringify({ authenticated: true }))
    const request = { method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(String(init.body)) : null }
    sent.push(request)
    const { status = 200, body } = answer(request)
    return new Response(JSON.stringify(body), { status })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.cookie = `${SENT_COOKIE}=; path=/; max-age=0`
})

const inConsole = (proof: Partial<Proof>, children: React.ReactNode, role: "core" | "admin" = "core") =>
  render(
    <ConsoleProvider leader={{ memberId: "me", email: PAOLO, role }} proof={{ ...WITH_CODES, ...proof }}>
      {children}
    </ConsoleProvider>,
  )
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }))
const box = () => screen.getByLabelText("6-digit code")
const asked = (method: string, url: string) => sent.filter((one) => one.method === method && one.url === url)

describe("\"Your PIN first\"", () => {
  /** Something with people's details in it. The server wants to know who's asking first. */
  function Details() {
    const { call } = useConsole()
    const [shown, setShown] = useState("closed")
    return <button onClick={() => void call<{ name: string }>("/api/admin/members/hannah").then(({ name }) => setShown(name))}>{shown}</button>
  }
  let proven = false
  beforeEach(() => {
    proven = false
    answer = ({ method, url }) => {
      if (url === "/api/admin/members/hannah") return proven ? { body: { name: "Hannah" } } : { status: 401, body: { error: "Enter your PIN to open this.", code: "PIN_NEEDED" } }
      if (method === "PUT") proven = true
      return { body: { ok: true } }
    }
  })

  it("takes a code sent to their own email, and carries on with what they were opening", async () => {
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByLabelText("Your PIN")).toBeInTheDocument()
    await tap("Forgot it? Email me a code")
    // The server knows who they are. The page doesn't say where it should go.
    expect(asked("POST", MY_CODE)).toEqual([{ method: "POST", url: MY_CODE, body: null }])
    expect(screen.getByText(/We sent a code to/)).toHaveTextContent(PAOLO)
    expect(box()).toHaveFocus()
    await userEvent.type(box(), "482913")
    expect(asked("PUT", MY_CODE)[0].body).toEqual({ code: "482913" })
    expect(await screen.findByRole("button", { name: "Hannah" })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  // The door list on the laptop's own screen, and the big screen on the projector.
  it("goes on by itself once they've typed it in another window", async () => {
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByRole("dialog", { name: "Your PIN first" })).toBeInTheDocument()
    proven = true
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-console-open", newValue: "1" })))
    expect(await screen.findByRole("button", { name: "Hannah" })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("offers a PIN to whoever has none, because there are only so many codes in half an hour", async () => {
    inConsole({ hasPin: false }, <Details />)
    await tap("closed")
    await tap("Email me a code")
    await userEvent.type(box(), "482913")
    const sheet = await screen.findByRole("dialog", { name: "Choose a PIN" })
    // What they were opening waits until they've chosen one, or don't want to.
    expect(screen.queryByRole("button", { name: "Hannah" })).toBeNull()
    await userEvent.click(within(sheet).getByRole("button", { name: "Close" }))
    expect(await screen.findByRole("button", { name: "Hannah" })).toBeInTheDocument()
  })

  it("says that the big screen is why it asks again, and doesn't promise twelve hours then", async () => {
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByRole("dialog")).toHaveTextContent("You won't be asked again for 12 hours.")
    cleanup()
    const answers = answer
    answer = (request) => (request.url.includes("/members/") && !proven ? { status: 401, body: { error: "Enter your PIN to open this.", code: "PIN_NEEDED", screen: true } } : answers(request))
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByRole("dialog")).toHaveTextContent("The big screen is open on this device, so everything else asks who you are.")
    expect(screen.getByRole("dialog")).not.toHaveTextContent("12 hours")
  })

  it("starts all over in every tab when somebody signs in, because it may be another leader", async () => {
    const reload = vi.fn()
    vi.stubGlobal("location", { ...window.location, reload })
    inConsole({}, <Details />)
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-signed-in", newValue: "1" })))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("leaves the big screen as it is then: loaded again, it would close what they've only just opened", async () => {
    const reload = vi.fn()
    vi.stubGlobal("location", { ...window.location, pathname: "/admin/live", reload })
    answer = () => ({ body: { authenticated: false } })
    inConsole({}, <p>12 here</p>)
    expect(await screen.findByRole("dialog", { name: "Your sign-in has ended" })).toBeInTheDocument()
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-signed-in", newValue: "1" })))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(reload).not.toHaveBeenCalled()
  })

  it("says whose PIN, without the whole address, and lets anybody else sign in", async () => {
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByRole("dialog")).toHaveTextContent("Signed in as pa…@example.com.")
    expect(screen.getByRole("dialog")).not.toHaveTextContent(PAOLO)
    const goTo = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign: goTo })
    await tap("Not you? Sign out")
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/admin/login"))
    expect(asked("POST", "/api/admin/logout")).toHaveLength(1)
  })

  it("starts with the code for someone who never chose a PIN", async () => {
    inConsole({ hasPin: false }, <Details />)
    await tap("closed")
    expect(await screen.findByRole("dialog", { name: "First, a code" })).toBeInTheDocument()
    expect(screen.queryByLabelText(/PIN/)).toBeNull()
    expect(sent.filter(({ url }) => url === MY_CODE)).toEqual([])
    await tap("Email me a code")
    expect(box()).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "My PIN instead" })).toBeNull()
  })

  it("is back at the box if the page was thrown away while they looked for the email", async () => {
    document.cookie = `${SENT_COOKIE}=${encodeURIComponent(`${Math.floor(Date.now() / 1000)} ${PAOLO}`)}; path=/`
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByLabelText("6-digit code")).toHaveFocus()
    // They remembered it after all, and then they didn't.
    await tap("My PIN instead")
    expect(screen.getByLabelText("Your PIN")).toHaveFocus()
    await tap("Type the code instead")
    expect(box()).toBeInTheDocument()
    expect(asked("POST", MY_CODE)).toEqual([])
  })

  it("doesn't take a code that's on its way to somebody else for theirs", async () => {
    document.cookie = `${SENT_COOKIE}=${encodeURIComponent(`${Math.floor(Date.now() / 1000)} bea@example.com`)}; path=/`
    inConsole({}, <Details />)
    await tap("closed")
    expect(await screen.findByLabelText("Your PIN")).toBeInTheDocument()
  })

  it("says so when it can't be sent, with the PIN still there", async () => {
    const usual = answer
    answer = (request) => (request.url === MY_CODE ? { status: 503, body: { error: "We can't send emails right now. Use your PIN, or ask an admin." } } : usual(request))
    inConsole({}, <Details />)
    await tap("closed")
    await screen.findByLabelText("Your PIN")
    await tap("Forgot it? Email me a code")
    expect(await screen.findByRole("alert")).toHaveTextContent("We can't send emails right now.")
    expect(screen.getByLabelText("Your PIN")).toBeInTheDocument()
  })

  it("is only about the PIN where email isn't set up", async () => {
    inConsole({ codes: false }, <Details />)
    await tap("closed")
    expect(await screen.findByLabelText("Your PIN")).toBeInTheDocument()
    expect(screen.getByRole("dialog")).not.toHaveTextContent(/code/i)
  })
})

describe("a new PIN", () => {
  const Sheet = () => {
    const [open, setOpen] = useState(true)
    return (
      <>
        <ChangePinSheet open={open} onClose={() => setOpen(false)} />
        <p>{open ? "sheet open" : "sheet closed"}</p>
      </>
    )
  }

  it("needs nothing else right after a code", async () => {
    inConsole({ hasPin: false, mayChoosePin: true }, <Sheet />)
    expect(screen.getByRole("dialog", { name: "Choose a PIN" })).toBeInTheDocument()
    expect(screen.queryByLabelText("Current PIN")).toBeNull()
    await userEvent.type(screen.getByLabelText("New PIN"), "1111")
    await tap("Save PIN")
    expect(screen.getByText(/too easy to guess/).closest("[aria-live=assertive]")).not.toBeNull()
    expect(sent).toEqual([])
    await userEvent.clear(screen.getByLabelText("New PIN"))
    await userEvent.type(screen.getByLabelText("New PIN"), "739155")
    await tap("Save PIN")
    expect(await screen.findByText("sheet closed")).toBeInTheDocument()
    expect(sent).toEqual([{ method: "POST", url: "/api/admin/new-pin", body: { newPin: "739155" } }])
  })

  it("asks for another code when the last one was too long ago, and says why", async () => {
    answer = ({ url }) =>
      url === "/api/admin/new-pin" ? { status: 401, body: { error: "Your code was a while ago. Ask for a new one first.", code: "CODE_NEEDED" } } : { body: { ok: true } }
    inConsole({ mayChoosePin: true }, <Sheet />)
    await userEvent.type(screen.getByLabelText("New PIN"), "739155")
    await tap("Save PIN")
    expect(await screen.findByRole("alert")).toHaveTextContent("Your code was a while ago. Ask for a new one first.")
    await tap("Email me a code")
    await userEvent.type(box(), "482913")
    expect(await screen.findByLabelText("New PIN")).toHaveFocus()
  })

  it("takes a code when they forgot the old one", async () => {
    inConsole({}, <Sheet />)
    expect(screen.getByLabelText("Current PIN")).toBeInTheDocument()
    await tap("I forgot my PIN")
    expect(screen.getByRole("dialog", { name: "Forgot your PIN?" })).toBeInTheDocument()
    await tap("Email me a code")
    await userEvent.type(box(), "482913")
    expect(await screen.findByRole("dialog", { name: "Choose a new PIN" })).toBeInTheDocument()
    expect(screen.queryByLabelText("Current PIN")).toBeNull()
  })

  it("is up to an admin for someone without one, where email isn't set up", () => {
    inConsole({ codes: false, hasPin: false }, <Sheet />)
    expect(screen.getByRole("dialog", { name: "Choose a PIN" })).toHaveTextContent("Ask an admin to give you one.")
    expect(screen.queryByRole("textbox")).toBeNull()
  })
})

it("My page shows a leader without a PIN where to choose one", async () => {
  answer = () => ({ body: { needed: true, asks: [], askLeader: true, inConsole: true } })
  render(<AskPin memberId="me" onOpen={() => {}} />)
  expect(await screen.findByRole("link", { name: "Open the leaders' pages" })).toHaveAttribute("href", "/admin")
  expect(screen.queryByText(/You'll need a leader for this/)).toBeNull()
})

describe("adding a leader", () => {
  async function addTala() {
    Element.prototype.scrollIntoView = () => {}
    inConsole({}, <AddLeaderSheet open onClose={() => {}} onAdded={() => {}} />, "admin")
    await userEvent.type(screen.getByLabelText("Email"), "tala@example.com")
    await userEvent.type(screen.getByLabelText("First name"), "Tala")
    await userEvent.type(screen.getByLabelText("Last name"), "Reyes")
    await tap("Add leader")
  }

  it("shows the PIN to give them when no email goes out right now, and says why there is one", async () => {
    answer = () => ({ body: { ok: true, email: "tala@example.com", role: "core", pin: "482913" } })
    await addTala()
    const sheet = await screen.findByRole("dialog", { name: "Tala Reyes's new PIN" })
    expect(sheet).toHaveTextContent(/482913.*no code would reach them.*Admin tools.*with tala@example.com\. There they tap Use my PIN instead\./)
    expect(screen.queryByText(/we'll send you a code/)).toBeNull()
  })

  it("doesn't tell someone who led already that their PIN is over", async () => {
    const tala = { memberId: "tala", name: "Tala Reyes", age: 30, email: "tala@example.com", leads: true }
    answer = ({ body }) =>
      (body as { confirm?: true }).confirm
        ? { body: { ok: true, email: "tala@example.com", role: "admin", pin: null } }
        : { status: 409, body: { error: "Someone's already using it.", code: "EXISTS", person: tala } }
    await addTala()
    await tap("Give them access")
    expect(await screen.findByRole("dialog", { name: "Tala Reyes can sign in now" })).toHaveTextContent("They keep the PIN they already have.")
    expect(screen.queryByText(/it doesn't work anymore/)).toBeNull()
  })

  it("gives the admin a message to send, with no PIN in it", async () => {
    answer = () => ({ body: { ok: true, email: "tala@example.com", role: "core", pin: null } })
    await addTala()
    const sheet = await screen.findByRole("dialog", { name: "Tala Reyes can sign in now" })
    expect(sheet).toHaveTextContent(
      `Open this, type your email (tala@example.com), and we'll send you a code: ${window.location.origin}/admin/login`,
    )
    expect(sheet).toHaveTextContent("If you had one before, it doesn't work anymore.")
    // The port in the address is the only number.
    expect(sheet).not.toHaveTextContent(/(?<!:)\b\d{4,8}\b/)
  })
})

describe("Admin tools", () => {
  const status = (more: object) => ({ on: false, from: null, missing: null, ...more })

  it("sends a test, and says where to look for it", async () => {
    answer = ({ method }) => (method === "POST" ? { body: { to: PAOLO } } : { body: status({ on: true, from: "ctj.marikina@gmail.com" }) })
    inConsole({}, <EmailCodes />, "admin")
    expect(await screen.findByText(/It comes from ctj.marikina@gmail.com/)).toBeInTheDocument()
    await tap("Send a test to my email")
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(`Sent to ${PAOLO}. It should be there in a minute. If it isn't, look in Spam.`))
  })

  it("says what to do when it fails, and that PINs still work", async () => {
    answer = ({ method }) =>
      method === "POST" ? { status: 502, body: { error: "The mail server doesn't accept the app password." } } : { body: status({ on: true, from: "ctj.marikina@gmail.com" }) }
    inConsole({}, <EmailCodes />, "admin")
    await screen.findByText(/It comes from/)
    await tap("Send a test to my email")
    expect(await screen.findByRole("alert")).toHaveTextContent("The mail server doesn't accept the app password.")
    expect(screen.getByText(/Until it works, leaders can sign in with their PIN/)).toHaveTextContent("Let leaders sign in with a code")
  })

  it("says where the steps are while it's off, or which half is missing", async () => {
    answer = () => ({ body: status({}) })
    inConsole({}, <EmailCodes />, "admin")
    const [, guide, heading] = (await screen.findByText(/The steps are in/)).textContent!.match(/in (\S+\.md).*“(.+)”/)!
    expect(readFileSync(guide, "utf8")).toContain(`\n## ${heading}\n`)
    cleanup()
    answer = () => ({ body: status({ missing: "GMAIL_APP_PASSWORD" }) })
    inConsole({}, <EmailCodes />, "admin")
    expect(await screen.findByText("GMAIL_APP_PASSWORD")).toBeInTheDocument()
  })
})
