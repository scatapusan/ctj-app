import { PhotoProblem } from "@/lib/shrink-photo"
import { heardBack } from "@/lib/signal"

/**
 * Talking to our own API from the browser, on the kind of signal people have
 * in a church hall.
 *
 * Every call gives up after a while instead of spinning forever, reads are
 * tried once more by themselves, and every failure comes back as words a person
 * can act on. A failure is always thrown, never returned as empty data: "no
 * events" and "couldn't load events" must not look the same.
 */

export class ApiFailure extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when there was no answer at all. */
    readonly status: number,
    readonly code?: string,
    /** The whole reply, for answers that carry more than a message. */
    readonly body?: Record<string, unknown>,
  ) {
    super(message)
    this.name = "ApiFailure"
  }
  get offline() {
    return this.status === 0
  }
}

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  /** Sent as JSON, unless it is FormData. */
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
  /** "omit" when the server mustn't even be told who this phone remembers. */
  credentials?: "omit"
  /** "no-referrer" when it mustn't be told which page this comes from either. */
  referrerPolicy?: "no-referrer"
  /** It still arrives when the page goes away in the middle of it. */
  keepalive?: boolean
}

const NO_SIGNAL = "No signal. Check your connection and try again."

export async function api<T = Record<string, unknown>>(url: string, options: ApiOptions = {}): Promise<T> {
  const { method = "GET", body, signal, timeoutMs = 15_000, credentials = "same-origin", referrerPolicy, keepalive } = options
  const attempts = method === "GET" ? 2 : 1

  for (let attempt = 1; ; attempt++) {
    const timer = new AbortController()
    const timeout = setTimeout(() => timer.abort(), timeoutMs)
    const cancel = () => timer.abort()
    signal?.addEventListener("abort", cancel, { once: true })
    try {
      const form = typeof FormData !== "undefined" && body instanceof FormData
      const response = await fetch(url, {
        method,
        credentials,
        referrerPolicy,
        headers: body !== undefined && !form ? { "Content-Type": "application/json" } : undefined,
        body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
        signal: timer.signal,
        keepalive,
      })
      heardBack(true)
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null
      if (!response.ok) {
        throw new ApiFailure(
          typeof data?.error === "string" ? data.error : "Something went wrong. Please try again.",
          response.status,
          typeof data?.code === "string" ? data.code : undefined,
          data ?? undefined,
        )
      }
      return data as T
    } catch (error) {
      if (error instanceof ApiFailure) throw error
      if (signal?.aborted) throw error
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 800))
        continue
      }
      heardBack(false)
      throw new ApiFailure(NO_SIGNAL, 0)
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener("abort", cancel)
    }
  }
}

/** The words for any failure, whatever was thrown. */
export function messageOf(error: unknown): string {
  return error instanceof ApiFailure || error instanceof PhotoProblem ? error.message : "Something went wrong. Please try again."
}
