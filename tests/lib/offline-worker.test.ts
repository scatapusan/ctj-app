// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/** The page's side of public/sw.js, with a pretend one to talk to. */
type Worker = { state: string; postMessage: ReturnType<typeof vi.fn>; addEventListener: (type: string, done: () => void) => void }
let active: Worker
let registered: object | undefined
const register = vi.fn()
const unregister = vi.fn()

function phone({ serviceWorker = true } = {}) {
  const container = { register, ready: Promise.resolve({ active }), getRegistration: async () => registered, getRegistrations: async () => [{ unregister }], controller: null }
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), serviceWorker ? { serviceWorker: container } : {}))
}
/** The file remembers that it has started, so each test gets a fresh one. */
const load = async () => {
  vi.resetModules()
  return import("@/components/public/offline/worker")
}

beforeEach(() => {
  active = { state: "activated", postMessage: vi.fn(), addEventListener: vi.fn() }
  registered = { active }
  register.mockReset().mockResolvedValue({})
  vi.stubEnv("NODE_ENV", "production")
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("starting it", () => {
  it("is done once for all pages, and tells it what was opened", async () => {
    phone()
    const { keepOnPhone } = await load()
    await Promise.all([keepOnPhone("/study"), keepOnPhone("/bible/john/3")])
    expect(register).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledWith("/sw.js", { updateViaCache: "none" })
    expect(active.postMessage.mock.calls).toEqual([[{ keep: "/study" }], [{ keep: "/bible/john/3" }]])
  })

  it("never happens while developing, where one from a real build goes away, or in a browser that has no such thing", async () => {
    phone({ serviceWorker: false })
    expect(await (await load()).worker()).toBeNull()
    phone()
    vi.stubEnv("NODE_ENV", "development")
    expect(await (await load()).worker()).toBeNull()
    expect(register).not.toHaveBeenCalled()
    expect(unregister).toHaveBeenCalledTimes(1)
  })

  it("lets the page itself load first", async () => {
    phone()
    vi.spyOn(document, "readyState", "get").mockReturnValue("interactive")
    const started = (await load()).worker()
    await Promise.resolve()
    expect(register).not.toHaveBeenCalled()
    window.dispatchEvent(new Event("load"))
    expect(await started).not.toBeNull()
  })

  it("comes to nothing when it's switched off, because it takes itself away while it starts", async () => {
    active.state = "activating"
    active.addEventListener = (_, done) => {
      registered = undefined
      done()
    }
    phone()
    expect(await (await load()).worker()).toBeNull()
  })

  it("comes to nothing without signal, unless there's one from last time", async () => {
    phone()
    register.mockRejectedValue(new TypeError("Failed to fetch"))
    expect(await (await load()).worker()).toBeNull()
  })
})

describe("asking whether a page would open", () => {
  it("works on the very first page too, before the worker is in charge of it", async () => {
    active.postMessage.mockImplementation(({ has }: { has: string }, [port]: MessagePort[]) => port.postMessage(has === "/bible/john/3"))
    phone()
    const { opensWithoutSignal } = await load()
    expect(await opensWithoutSignal("/bible/john/3")).toBe(true)
    expect(await opensWithoutSignal("/me")).toBe(false)
  })

  it("is a no when nobody answers", async () => {
    vi.useFakeTimers()
    phone()
    const { opensWithoutSignal } = await load()
    const answer = opensWithoutSignal("/bible/john/3")
    await vi.advanceTimersByTimeAsync(1600)
    expect(await answer).toBe(false)
    registered = undefined
    expect(await opensWithoutSignal("/bible/john/3")).toBe(false)
  })
})
