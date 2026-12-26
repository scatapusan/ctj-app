// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }))
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<object>()),
  api: async () => ({ needed: false, asks: [], askLeader: false }),
}))

import { clearCookies, cookieValue, jar, startApp } from "./app"
import { rememberPeople } from "@/lib/people-cookie"
import MePage from "@/app/me/page"

/** My page, opened on a phone that somebody has told to remember them. */
const app = startApp()
const idOf = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
async function open() {
  cleanup()
  const { container } = render(await MePage())
  return container
}

beforeEach(() => {
  clearCookies()
  window.scrollTo = () => undefined
  // Supabase takes the pretend browser for a real one with too many copies of itself.
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it("says hello to whoever it remembers, by first name, and shows nothing else before the PIN", async () => {
  await rememberPeople([await idOf("Hannah")])
  expect(await open()).toHaveTextContent("Hi, Hannah!")
  expect(document.body.innerHTML).not.toMatch(/Pascual|hannah\.pascual|0917/)
  await rememberPeople([await idOf("Kyla")])
  await open()
  expect(screen.getAllByRole("button", { name: /^(Kyla E\.|Hannah P\.)$/ }).map((one) => one.textContent)).toEqual(["Kyla E.", "Hannah P."])
})

it("knows nobody when it was never told, when someone changed the cookie, and when the person is gone", async () => {
  expect(await open()).toHaveTextContent("Let's find you")
  await rememberPeople([await idOf("Hannah")])
  const [, signature] = cookieValue("ctj_people")!.split(".")
  jar.set("ctj_people", `${Buffer.from(await idOf("Kyla")).toString("base64url")}.${signature}`)
  expect(await open()).toHaveTextContent("Let's find you")
  await rememberPeople(["00000000-0000-4000-8000-000000000001"])
  expect(await open()).toHaveTextContent("Let's find you")
})
