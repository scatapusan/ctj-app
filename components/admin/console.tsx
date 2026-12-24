"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { PinDialog } from "@/components/admin/pin-dialog"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf, type ApiOptions } from "@/lib/api-client"

export interface Leader {
  memberId: string
  email: string
  role: "admin" | "core"
}

interface ConsoleValue extends Leader {
  isAdmin: boolean
  /**
   * Call a leader API route. If the route wants a recent PIN, this asks for one
   * and carries on, so no screen has to know which routes do. If the leader
   * backs out it throws, like any other failure.
   */
  call: <T = Record<string, unknown>>(url: string, options?: ApiOptions) => Promise<T>
}

const ConsoleContext = createContext<ConsoleValue | null>(null)

export function useConsole(): ConsoleValue {
  const value = useContext(ConsoleContext)
  if (!value) throw new Error("useConsole must be used inside <ConsoleProvider>")
  return value
}

/** Thrown when a leader closes the PIN box. Screens can stay quiet about it. */
export class PinDeclined extends ApiFailure {
  constructor() {
    super("Type your PIN to open this.", 401, "PIN_DECLINED")
  }
}

/**
 * Who is signed in comes from the server with the page itself. The console used
 * to ask after loading, start everyone as "not an admin", and rearrange its
 * buttons under people's fingers when the answer came.
 */
export function ConsoleProvider({ leader, children }: { leader: Leader; children: React.ReactNode }) {
  const [asking, setAsking] = useState(false)
  const [ended, setEnded] = useState(false)
  // Several calls can hit the PIN wall at once; they all wait on one dialog.
  const waiting = useRef<((ok: boolean) => void)[]>([])

  const askPin = useCallback(() => {
    setAsking(true)
    return new Promise<boolean>((resolve) => waiting.current.push(resolve))
  }, [])

  const settle = useCallback((ok: boolean) => {
    setAsking(false)
    const resolvers = waiting.current
    waiting.current = []
    resolvers.forEach((resolve) => resolve(ok))
  }, [])

  const call = useCallback(
    async <T,>(url: string, options?: ApiOptions): Promise<T> => {
      try {
        return await api<T>(url, options)
      } catch (error) {
        if (!(error instanceof ApiFailure)) throw error
        if (error.code === "PIN_NEEDED") {
          if (!(await askPin())) throw new PinDeclined()
          return api<T>(url, options)
        }
        if (error.status === 403 && error.message === "Forbidden") setEnded(true)
        throw error
      }
    },
    [askPin],
  )

  // Coming back to the app is a visit: renew the sign-in, and notice if it has
  // been ended from somewhere else. A failed check changes nothing.
  useEffect(() => {
    async function visit() {
      if (document.visibilityState !== "visible") return
      const me = await api<{ authenticated: boolean }>("/api/admin/me").catch(() => null)
      if (me && !me.authenticated) setEnded(true)
    }
    void visit()
    document.addEventListener("visibilitychange", visit)
    return () => document.removeEventListener("visibilitychange", visit)
  }, [])

  const { memberId, email, role } = leader
  const value = useMemo<ConsoleValue>(
    () => ({ memberId, email, role, isAdmin: role === "admin", call }),
    [memberId, email, role, call],
  )

  return (
    <ConsoleContext.Provider value={value}>
      {children}
      <PinDialog open={asking} onDone={() => settle(true)} onCancel={() => settle(false)} />
      <Sheet
        open={ended}
        onClose={() => setEnded(false)}
        title="Your sign-in has ended"
        description="Sign in again to carry on. Nothing you already saved is lost."
        size="sm"
        dismissible={false}
      >
        <Button
          className="w-full"
          onClick={() => {
            const here = window.location.pathname + window.location.search
            window.location.assign(`/admin/login?next=${encodeURIComponent(here)}`)
          }}
        >
          Sign in again
        </Button>
      </Sheet>
    </ConsoleContext.Provider>
  )
}

export interface Loaded<T> {
  data: T | null
  /** Set when the last try failed. `data` still holds the last good answer. */
  error: string | null
  /** The same failure, for a screen that treats some kinds differently. */
  failure: ApiFailure | null
  loading: boolean
  reload: () => Promise<void>
  /** Change what's on screen straight away, ahead of the server. */
  setData: React.Dispatch<React.SetStateAction<T | null>>
}

/**
 * Load a leader route, and keep it fresh.
 *
 * Replies for an address we've since moved away from are dropped: on slow
 * signal, tapping two events quickly used to show one event's people under the
 * other's name. A refresh that fails leaves the last good list alone and says so.
 */
export function useLeaderData<T>(url: string | null, { refreshMs }: { refreshMs?: number } = {}): Loaded<T> {
  const { call } = useConsole()
  const [data, setData] = useState<T | null>(null)
  const [failure, setFailure] = useState<ApiFailure | null>(null)
  const [loading, setLoading] = useState(url !== null)
  const current = useRef<string | null>(null)

  const load = useCallback(
    async (quiet: boolean) => {
      if (!url) return
      if (!quiet) setLoading(true)
      try {
        const next = await call<T>(url)
        if (current.current !== url) return
        setData(next)
        setFailure(null)
      } catch (error) {
        if (current.current !== url) return
        setFailure(error instanceof ApiFailure ? error : new ApiFailure(messageOf(error), 0))
      } finally {
        if (current.current === url) setLoading(false)
      }
    },
    [call, url],
  )

  useEffect(() => {
    current.current = url
    setData(null)
    setFailure(null)
    setLoading(url !== null)
    void load(false)
    return () => {
      current.current = null
    }
  }, [url, load])

  useEffect(() => {
    if (!refreshMs || !url) return
    const refresh = () => {
      if (document.visibilityState === "visible") void load(true)
    }
    const timer = setInterval(refresh, refreshMs)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [refreshMs, url, load])

  return {
    data,
    error: failure?.message ?? null,
    failure,
    loading,
    reload: useCallback(() => load(false), [load]),
    setData,
  }
}
