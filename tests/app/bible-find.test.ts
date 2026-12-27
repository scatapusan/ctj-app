import { describe, expect, it } from "vitest"
import { POST } from "@/app/bible/find/route"

/** The search box, sent by a browser that our code hasn't reached yet. */
async function send(q?: string) {
  const answer = await POST(new Request("https://example.com/bible/find", { method: "POST", body: new URLSearchParams(q === undefined ? {} : { q }) }))
  return { status: answer.status, to: answer.headers.get("Location"), cookie: answer.headers.get("Set-Cookie") }
}

describe("the search box before our code is there", () => {
  it("goes to what's found", async () => {
    expect(await send("love")).toEqual({ status: 303, to: "/bible?q=love", cookie: null })
    expect(await send(" John 3:16 ")).toEqual({ status: 303, to: "/bible?q=John+3%3A16", cookie: null })
  })

  it("leaves what hurts out of the address", async () => {
    const { status, to, cookie } = await send("gusto ko na mamatay")
    expect(status).toBe(303)
    const own = /^\/bible\?q=&own=([a-z0-9]+)$/.exec(to!)![1]
    expect(cookie).toBe(`ctj_typed=${own}.gusto%20ko%20na%20mamatay; path=/bible; max-age=300; samesite=strict`)
  })

  it("isn't thrown off by nothing, or by far too much", async () => {
    expect((await send()).to).toBe("/bible")
    expect((await send("   ")).to).toBe("/bible")
    expect(decodeURIComponent((await send("love ".repeat(500))).to!).length).toBeLessThan(220)
    const odd = await POST(new Request("https://example.com/bible/find", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } }))
    expect(odd.headers.get("Location")).toBe("/bible")
  })
})
