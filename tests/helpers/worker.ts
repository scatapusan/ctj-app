import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * public/sw.js, running in a pretend browser: its caches, a network that can be
 * told what to answer, and the events a browser would send it.
 */

export const ORIGIN = "https://ctj.example"
const pathOf = (request: string | { url: string }) => new URL(typeof request === "string" ? request : request.url, ORIGIN).href

/** Like the browser's: what goes in last is listed last, and a body can only be read once from each copy. */
export class FakeCache {
  private kept = new Map<string, Response>()
  async match(request: string | { url: string }) {
    return this.kept.get(pathOf(request))?.clone()
  }
  async matchAll() {
    return [...this.kept.values()].map((response) => response.clone())
  }
  async put(request: string | { url: string }, response: Response) {
    if (response.bodyUsed) throw new TypeError("The body was read already")
    const body = await response.arrayBuffer()
    this.kept.delete(pathOf(request))
    this.kept.set(pathOf(request), new Response(body, { status: response.status, headers: response.headers }))
  }
  async delete(request: string | { url: string }) {
    return this.kept.delete(pathOf(request))
  }
  async keys() {
    return [...this.kept.keys()].map((url) => ({ url }))
  }
}

export class FakeCaches {
  private all = new Map<string, FakeCache>()
  async open(name: string) {
    if (!this.all.has(name)) this.all.set(name, new FakeCache())
    return this.all.get(name)!
  }
  has = async (name: string) => this.all.has(name)
  keys = async () => [...this.all.keys()]
  delete = async (name: string) => this.all.delete(name)
  async match(request: string | { url: string }, { cacheName }: { cacheName?: string } = {}) {
    for (const [name, cache] of this.all) {
      const found = (!cacheName || cacheName === name) && (await cache.match(request))
      if (found) return found
    }
  }
  /** Every address in every cache. */
  async paths() {
    const caches = await Promise.all([...this.all.values()].map((cache) => cache.keys()))
    return caches.flat().map(({ url }) => url.slice(ORIGIN.length))
  }
  async everyWord() {
    const caches = await Promise.all([...this.all.values()].map((cache) => cache.matchAll()))
    return (await Promise.all(caches.flat().map((response) => response.text()))).join("\n")
  }
}

/** What the network says to one request. "nothing" fails at once, "silence" never answers. */
export type Reply = Response | "nothing" | "silence" | Promise<Response>
export type Network = (path: string, init: RequestInit) => Reply

type Handler = (event: Record<string, unknown>) => void

export function startWorker({ network, caches = new FakeCaches(), change = (code: string) => code }: { network: Network; caches?: FakeCaches; change?: (code: string) => string }) {
  const handlers = new Map<string, Handler>()
  const asked: { path: string; init: RequestInit }[] = []
  const did = { claimed: false, unregistered: false }
  /** What it told the pages that are open. */
  const heard: unknown[] = []
  const online = { network }

  const fetch = async (request: string | { url: string }, init: RequestInit = {}) => {
    const path = pathOf(request).slice(ORIGIN.length)
    asked.push({ path, init })
    const reply = online.network(path, init)
    if (reply === "nothing") throw new TypeError("Failed to fetch")
    return reply === "silence" ? new Promise<Response>(() => {}) : reply
  }
  const self = {
    location: new URL("/sw.js", ORIGIN),
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: () => {},
    clients: { claim: async () => void (did.claimed = true), matchAll: async () => [{ postMessage: (said: unknown) => void heard.push(said) }] },
    registration: { unregister: async () => void (did.unregistered = true) },
  }
  const code = change(readFileSync(join(process.cwd(), "public/sw.js"), "utf8"))
  new Function("self", "caches", "fetch", code)(self, caches, fetch)

  /** Sends an event, and waits for all it wants to be waited for. What it answers is null when it leaves the request alone. */
  async function send(type: string, event: Record<string, unknown> = {}) {
    const work: Promise<unknown>[] = []
    let answer: Promise<Response> | null = null
    handlers.get(type)?.({
      ...event,
      waitUntil: (promise: Promise<unknown>) => void work.push(promise),
      respondWith: (promise: Promise<Response>) => void (answer = promise),
    })
    const settle = async () => {
      for (let done = 0; done < work.length; done++) await work[done]
    }
    const response = await (answer as Promise<Response> | null)
    await settle()
    return response
  }
  const get = (address: string, extra: { mode?: string; headers?: Record<string, string>; method?: string } = {}) => {
    const { mode = "cors", method = "GET", headers } = extra
    return send("fetch", { request: { url: new URL(address, ORIGIN).href, method, mode, headers: new Headers(headers) } })
  }

  return {
    caches,
    asked,
    did,
    heard,
    handles: (type: string) => handlers.has(type),
    /** From now on, the network says this. */
    now: (next: Network) => void (online.network = next),
    install: () => send("install"),
    activate: () => send("activate"),
    get,
    /** A page by its address, or by a link that loads all of it. */
    open: (address: string) => get(address, { mode: "navigate" }),
    /** What Next asks for when someone goes from one page to the next. */
    part: (address: string, headers = {}) => get(`${address}${address.includes("?") ? "&" : "?"}_rsc=1a2b3`, { headers: { RSC: "1", ...headers } }),
    /** What our own pages say once they're open. */
    opened: (address: string) => send("message", { data: { keep: address } }),
    has: (address: string, exactly = false) =>
      new Promise<boolean>((resolve) => void send("message", { data: { has: address, exactly }, ports: [{ postMessage: resolve }] })),
  }
}
