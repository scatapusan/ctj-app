// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { LostFilesBar, watchForLostFiles } from "@/components/public/lost-files"
import { PublicShell } from "@/components/public/shell"

/**
 * One script lost on weak signal used to leave a page grey for good, without a
 * word. The bar has to say so, and must never be there on a page that works.
 */

const page = (
  <>
    <LostFilesBar />
    <PublicShell>
      <button>Find me</button>
    </PublicShell>
  </>
)

/** Everything the watcher listens to, so one test's doesn't hear the next one's. */
let listening: AbortController

/** The page as it arrives: its HTML, and the script in its head already running. */
function arrive() {
  const add = window.addEventListener.bind(window)
  const spy = vi.spyOn(window, "addEventListener").mockImplementation((type: string, listener: unknown, capture?: unknown) =>
    add(type, listener as EventListener, { capture: capture === true, signal: listening.signal }),
  )
  window.eval(watchForLostFiles)
  spy.mockRestore()
  const root = document.body.appendChild(document.createElement("div"))
  return {
    parsed: () => {
      root.innerHTML = renderToString(page)
    },
    allHere: () => window.dispatchEvent(new Event("DOMContentLoaded")),
    wakesUp: () => render(page, { container: root, hydrate: true }),
  }
}

function lose(tag: "script" | "link" | "img", attributes: Record<string, string>) {
  const file = document.head.appendChild(document.createElement(tag))
  for (const [name, value] of Object.entries(attributes)) file.setAttribute(name, value)
  file.dispatchEvent(new Event("error"))
}
const OURS = "/_next/static/chunks/app/attend/page-1a2b.js"

const bar = () => screen.queryByRole("alert")

beforeEach(() => {
  vi.useFakeTimers()
  listening = new AbortController()
})
afterEach(() => {
  listening.abort()
  cleanup()
  document.body.innerHTML = ""
  document.head.innerHTML = ""
  document.documentElement.removeAttribute("data-still-loading")
  vi.useRealTimers()
})

describe("a page with a file missing", () => {
  it("says so at once, with a way to ask for it again", () => {
    const { parsed, allHere } = arrive()
    parsed()
    allHere()
    expect(bar()).toBeNull()
    lose("script", { src: OURS })
    expect(bar()).toHaveTextContent("This page didn't load all the way.")
    // An empty address is this same one, whatever it was.
    expect(screen.getByText("Reload")).toHaveAttribute("href", "")
  })

  it("says so even when the file was lost before the rest of the page had come", () => {
    const { parsed, allHere } = arrive()
    lose("script", { src: OURS })
    parsed()
    allHere()
    expect(bar()).toBeInTheDocument()
  })

  it("says so after twelve seconds when a file neither comes nor fails, and takes it back if it wakes up after all", () => {
    const { parsed, allHere, wakesUp } = arrive()
    parsed()
    allHere()
    act(() => vi.advanceTimersByTime(11_900))
    expect(bar()).toBeNull()
    act(() => vi.advanceTimersByTime(200))
    expect(bar()).toBeInTheDocument()
    wakesUp()
    expect(bar()).toBeNull()
  })

  it("keeps saying so without its stylesheet, because it works but looks broken", () => {
    const { parsed, allHere, wakesUp } = arrive()
    parsed()
    lose("link", { rel: "stylesheet", href: "/_next/static/css/1a2b.css" })
    allHere()
    wakesUp()
    expect(bar()).toBeInTheDocument()
  })
})

describe("a page that's fine", () => {
  it("never shows it, however long it stays open and whatever fails later", () => {
    const { parsed, allHere, wakesUp } = arrive()
    parsed()
    allHere()
    wakesUp()
    act(() => vi.advanceTimersByTime(60_000))
    // Fetched ahead for a page they may never open.
    lose("script", { src: "/_next/static/chunks/app/privacy/page-3c4d.js" })
    expect(bar()).toBeNull()
  })

  it("isn't bothered by a photo or a font that didn't come, or by somebody else's script", () => {
    const { parsed, allHere } = arrive()
    parsed()
    allHere()
    lose("img", { src: "/_next/static/media/photo.png" })
    lose("link", { rel: "preload", as: "font", href: "/_next/static/media/gabarito.woff2" })
    lose("script", { src: "https://example.com/extension.js" })
    window.dispatchEvent(new Event("error"))
    expect(bar()).toBeNull()
  })
})
