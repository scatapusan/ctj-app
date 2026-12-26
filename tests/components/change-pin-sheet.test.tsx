// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ChangePinSheet } from "@/components/admin/change-pin-sheet"
import { ConsoleProvider } from "@/components/admin/console"

let reply: { status: number; body: unknown }
let sent: unknown[]

beforeEach(() => {
  sent = []
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/admin/me") return new Response(JSON.stringify({ authenticated: true }))
    sent.push(JSON.parse(String(init!.body)))
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  })
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "core@example.com", role: "core" }}>
      <ChangePinSheet open onClose={() => {}} />
    </ConsoleProvider>,
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function change(current: string, next: string) {
  await userEvent.type(screen.getByLabelText("Current PIN"), current)
  await userEvent.type(screen.getByLabelText("New PIN"), next)
  await userEvent.click(screen.getByRole("button", { name: "Change PIN" }))
}

it("puts the cursor in the new PIN when it's too easy, and has that read out", async () => {
  await change("1357", "1234")
  const message = screen.getByText(/too easy to guess/)
  expect(message.closest("[aria-live=assertive]")).not.toBeNull()
  expect(screen.getByLabelText("New PIN")).toHaveFocus()
  expect(sent).toEqual([])
  // Typing again takes the message away, so that the next one is news.
  await userEvent.type(screen.getByLabelText("New PIN"), "7")
  expect(screen.queryByText(/too easy to guess/)).toBeNull()
})

it("puts it in the current PIN when that's the wrong one, ready to type over", async () => {
  reply = { status: 401, body: { error: "That's not your PIN. Try again." } }
  await change("9999", "739155")
  const message = await screen.findByText("That's not your PIN. Try again.")
  expect(message.closest("[aria-live=assertive]")).not.toBeNull()
  const box = screen.getByLabelText("Current PIN") as HTMLInputElement
  await waitFor(() => expect(box).toHaveFocus())
  expect([box.selectionStart, box.selectionEnd]).toEqual([0, 4])
})
