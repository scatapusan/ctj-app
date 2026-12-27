// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { EventPrint } from "@/components/brand/event-print"
import { LookSheet, PickALook } from "@/components/look/pick-a-look"
import { choose } from "@/lib/look"

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })))
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = () => undefined
  choose({ look: "youth", mode: "light" })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("picking a look", () => {
  it("is two pictures and three words, each a real radio button", async () => {
    render(<PickALook />)
    const looks = screen.getByRole("group", { name: "Look" })
    const modes = screen.getByRole("group", { name: "Light or dark" })
    expect(within(looks).getByRole("radio", { name: "Youth" })).toBeChecked()
    expect(within(modes).getByRole("radio", { name: "Light" })).toBeChecked()
    await userEvent.click(within(looks).getByRole("radio", { name: "Young adult" }))
    await userEvent.click(within(modes).getByRole("radio", { name: "Dark" }))
    expect({ ...document.documentElement.dataset }).toEqual({ look: "young-adult", mode: "dark" })
    expect(within(looks).getByRole("radio", { name: "Young adult" })).toBeChecked()
    expect(within(modes).getByRole("radio", { name: "Like my phone" })).not.toBeChecked()
  })

  it("is one tap away in a menu", async () => {
    render(<LookSheet>Pick your look</LookSheet>)
    await userEvent.click(screen.getByRole("button", { name: "Pick your look" }))
    expect(within(await screen.findByRole("dialog", { name: "Pick your look" })).getAllByRole("radio")).toHaveLength(5)
  })
})

it("has both prints on the page, because most pages are made once for everybody", () => {
  const { container } = render(<EventPrint seed="one" className="h-20" />)
  const [sole, upper] = [...container.firstElementChild!.children]
  expect(sole).toHaveClass("ya:hidden")
  expect(upper).toHaveClass("hidden", "ya:block")
  expect(sole.innerHTML).not.toBe(upper.innerHTML)
})
