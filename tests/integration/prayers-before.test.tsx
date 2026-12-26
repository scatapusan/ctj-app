import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { reply, request, startApp } from "./app"
import { newId } from "@/lib/new-id"
import { GET as home } from "@/app/api/admin/home/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as toRead } from "@/app/api/admin/prayers/route"
import { GET as waiting } from "@/app/api/admin/prayers/waiting/route"
import { POST as mine } from "@/app/api/prayers/mine/route"
import { GET as wall, POST as write } from "@/app/api/prayers/route"
import { POST as addUpdate } from "@/app/api/prayers/updates/route"
import PrayPage from "@/app/pray/page"

startApp({ skip: ["20261226"] })

it("there's a psalm to pray before the update has run, and nowhere to write", async () => {
  const page = renderToStaticMarkup(await PrayPage())
  expect(page).toContain("Soon we can pray for each other here")
  expect(page).toContain("lift up my eyes to the hills")
  expect(page).not.toMatch(/<button|<textarea/)
})

it("nobody writes into nothing before the update has run", async () => {
  expect((await reply(await wall())).body).toMatchObject({ enabled: false, prayers: [] })
  const form = { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words: "For my exams" }
  for (const answer of [await write(request("POST", form)), await addUpdate(request("POST", { ...form, prayerId: newId() }))]) {
    const { status, body } = await reply(answer)
    expect(status).toBe(409)
    expect(body.error).toBe("Praying together isn't switched on yet, so nothing was sent.")
  }
  // Not an empty list, or a phone would forget what was written on it.
  expect((await mine(request("POST", { keys: [form] }))).status).toBe(500)
})

it("nothing else breaks for leaders", async () => {
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
  expect((await reply(await toRead())).body).toMatchObject({ enabled: false, prayers: [] })
  expect(await reply(await waiting())).toEqual({ status: 200, body: { waiting: 0, serious: false } })
  const { status, body } = await reply(await home())
  expect(status).toBe(200)
  expect(body.prayers).toEqual({ waiting: 0, serious: false })
  expect(body.checks.find((check: { id: string }) => check.id === "discipleship").text).toContain("the Pray page")
})
