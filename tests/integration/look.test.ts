import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, request } from "./app"
import { POST as remember } from "@/app/api/look/route"

beforeEach(clearCookies)

describe("how somebody wants it on this phone", () => {
  it("is remembered", async () => {
    expect((await remember(request("POST", { look: "young-adult", mode: "phone" }))).status).toBe(204)
    expect(cookieValue("ctj_look")).toBe("young-adult.phone")
  })

  it("is one of the two, and nothing else ever gets into the cookie", async () => {
    for (const odd of [null, {}, { look: "neon", mode: "dark" }, { look: "youth" }, { look: "youth", mode: "dark; path=/x" }, "young-adult.dark"]) {
      expect((await remember(request("POST", odd))).status, JSON.stringify(odd)).toBe(400)
    }
    expect(cookieValue("ctj_look")).toBeFalsy()
  })
})
