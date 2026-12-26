// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import GuidePage from "@/app/admin/(dashboard)/guide/page"
import { OpenByLink } from "@/components/admin/open-by-link"
import { Disclosure } from "@/components/ui/disclosure"
import { readGuide } from "@/lib/guide"

const Page = () => (
  <>
    <OpenByLink />
    <a href="#when-it-sounds-serious">What if it sounds serious?</a>
    <a href="#nowhere">Nowhere</a>
    <Disclosure title="Praying together">
      <h3 id="when-it-sounds-serious">When it sounds serious</h3>
    </Disclosure>
    <Disclosure id="lessons" title="Lessons">
      <p>All of them</p>
    </Disclosure>
  </>
)
const open = () => [...document.querySelectorAll("details")].map((section) => section.open)
const scrolledTo = vi.fn()

beforeEach(() => {
  scrolledTo.mockClear()
  Element.prototype.scrollIntoView = function () {
    scrolledTo(this.id)
  }
})
afterEach(() => {
  cleanup()
  window.location.hash = ""
})

it("opens the section that a link is about, every time it's tapped", async () => {
  render(<Page />)
  expect(open()).toEqual([false, false])
  const link = screen.getByRole("link", { name: "What if it sounds serious?" })
  await userEvent.click(link)
  expect(open()).toEqual([true, false])
  expect(scrolledTo).toHaveBeenLastCalledWith("when-it-sounds-serious")
  document.querySelector("details")!.open = false
  await userEvent.click(link)
  expect(open()).toEqual([true, false])
  await userEvent.click(screen.getByRole("link", { name: "Nowhere" }))
  expect(open()).toEqual([true, false])
})

it("opens it for whoever was sent the link, too", () => {
  window.location.hash = "#lessons"
  render(<Page />)
  expect(open()).toEqual([false, true])
  expect(scrolledTo).toHaveBeenLastCalledWith("lessons")
})

it("goes to the title of a part of the guide, not to what's under it", async () => {
  render(await GuidePage())
  const { sections } = await readGuide()
  for (const { id, title } of sections) {
    expect(document.getElementById(id)!.querySelector("summary"), id).toHaveTextContent(title)
  }
})
