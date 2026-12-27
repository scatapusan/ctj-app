"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useClosesWithTheRest } from "@/components/admin/live/beside-the-screen"
import { PinDialog } from "@/components/admin/pin-dialog"
import { StillLoading } from "@/components/public/still-loading"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf, type ApiOptions } from "@/lib/api-client"
import { useNotesTouches } from "@/lib/last-touch"
import { tellOtherTabs, whenOtherTabsSay } from "@/lib/other-tabs"
import type { Proof } from "@/lib/sign-in-code"

export interface Leader {
  memberId: string
  email: string
  role: "admin" | "core"
}

interface ConsoleValue extends Leader {
  isAdmin: boolean
  proof: Proof
  /** They've typed a code, or chosen a PIN. */
  proved: (now: Partial<Proof>) => void
  /**
   * Call a leader API route. If the route wants a recent PIN, this asks for one
   * and carries on, so no screen has to know which routes do. If the leader
   * backs out it throws, like any other failure.
   */
  call: <T = Record<string, unknown>>(url: string, options?: ApiOptions) => Promise<T>
  /** Changes this leader has sent. Read by useLeaderData. */
  saves: React.RefObject<Saves>
}

interface Saves {
  /** On their way right now. */
  pending: number
  /** Ever sent, so a refresh can tell whether one began while it was away. */
  sent: number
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

const PIN_ONLY: Proof = { codes: false, hasPin: true, mayChoosePin: false }

/**
 * Who is signed in comes from the server with the page itself. The console used
 * to ask after loading, start everyone as "not an admin", and rearrange its
 * buttons under people's fingers when the answer came.
 */
export function ConsoleProvider({
  leader,
  proof: atFirst = PIN_ONLY,
  children,
}: {
  leader: Leader
  proof?: Proof
  children: React.ReactNode
}) {
  const [proof, setProof] = useState(atFirst)
  const proved = useCallback((now: Partial<Proof>) => setProof((before) => ({ ...before, ...now })), [])
  /** Why it asks: the big screen closed everything else here, or it's about people's details. */
  const [asking, setAsking] = useState<"screen" | "details" | null>(null)
  const [ended, setEnded] = useState(false)
  // Several calls can hit the PIN wall at once; they all wait on one dialog.
  const waiting = useRef<((ok: boolean) => void)[]>([])

  const askPin = useCallback((why: "screen" | "details") => {
    setAsking(why)
    return new Promise<boolean>((resolve) => waiting.current.push(resolve))
  }, [])

  const settle = useCallback((ok: boolean) => {
    setAsking(null)
    const resolvers = waiting.current
    waiting.current = []
    resolvers.forEach((resolve) => resolve(ok))
  }, [])

  // A laptop's own screen beside the projector: typed in one window, it's open in both.
  useEffect(() => whenOtherTabsSay("opened", () => waiting.current.length > 0 && settle(true)), [settle])
  // It may be another leader by now. A big screen shows the same whoever it is, and one that said "Your sign-in has
  // ended" goes on. Loaded again, it would close what they've only just opened, and drop out of full screen.
  useEffect(
    () =>
      whenOtherTabsSay("signedIn", () => {
        if (window.location.pathname === "/admin/live") setEnded(false)
        else window.location.reload()
      }),
    [],
  )
  function typed() {
    tellOtherTabs("opened")
    settle(true)
  }

  const saves = useRef<Saves>({ pending: 0, sent: 0 })
  const call = useCallback(
    async <T,>(url: string, options?: ApiOptions): Promise<T> => {
      const saving = options?.method !== undefined && options.method !== "GET"
      if (saving) {
        saves.current.pending++
        saves.current.sent++
      }
      try {
        return await api<T>(url, options)
      } catch (error) {
        if (!(error instanceof ApiFailure)) throw error
        if (error.code === "PIN_NEEDED") {
          if (!(await askPin(error.body?.screen ? "screen" : "details"))) throw new PinDeclined()
          return await api<T>(url, options)
        }
        if (error.status === 403 && error.message === "Forbidden") setEnded(true)
        throw error
      } finally {
        if (saving) saves.current.pending--
      }
    },
    [askPin],
  )

  // Coming back to the app is a visit: renew the sign-in, and notice if it has
  // been ended from somewhere else. A failed check changes nothing.
  useEffect(() => {
    async function visit() {
      if (document.visibilityState !== "visible") return
      const me = await api<{ authenticated: boolean }>(`/api/admin/me${window.location.pathname === "/admin/live" ? "?look" : ""}`).catch(() => null)
      if (me && !me.authenticated) setEnded(true)
    }
    void visit()
    document.addEventListener("visibilitychange", visit)
    return () => document.removeEventListener("visibilitychange", visit)
  }, [])

  useClosesWithTheRest()
  useNotesTouches()

  const { memberId, email, role } = leader
  const value = useMemo<ConsoleValue>(
    () => ({ memberId, email, role, isAdmin: role === "admin", proof, proved, call, saves }),
    [memberId, email, role, proof, proved, call],
  )

  return (
    <ConsoleContext.Provider value={value}>
      {children}
      <StillLoading />
      <PinDialog why={asking} onDone={typed} onCancel={() => settle(false)} />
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

/** How soon to ask again after a reply that was out of date when it came. */
const ASK_AGAIN_MS = 1_000

/**
 * Load a leader route, and keep it fresh.
 *
 * Replies for an address we've since moved away from are dropped: on slow
 * signal, tapping two events quickly used to show one event's people under the
 * other's name. A refresh that fails leaves the last good list alone and says so.
 *
 * So is a refresh that crossed with something this leader was saving. It was
 * written before their tap, and showing it would take the tap back off the
 * screen. It asks again a moment later. A page they've only just come to, with
 * nothing on it yet, shows it until then.
 */
export function useLeaderData<T>(
  url: string | null,
  {
    refreshMs,
    onReturnOnly,
    start = null,
  }: {
    /** Ask again this often, and when somebody comes back to the page. Infinity is only when they come back. */
    refreshMs?: number
    /** A part of the answer that the clock doesn't change. It takes somebody who opens the page, or comes back to it. */
    onReturnOnly?: keyof T
    /** What this address gave last time, to show at once while a fresh one is on its way. */
    start?: T | null
  } = {},
): Loaded<T> {
  const { call, saves } = useConsole()
  const [first] = useState({ url, data: start })
  const [data, setData] = useState<T | null>(first.data)
  const shown = useRef(false)
  const [failure, setFailure] = useState<ApiFailure | null>(null)
  const [loading, setLoading] = useState(url !== null)
  const current = useRef<string | null>(null)

  const load = useCallback(
    async (quiet: boolean, byTheClock = false): Promise<void> => {
      if (!url) return
      if (!quiet) setLoading(true)
      const { pending, sent } = saves.current
      try {
        const next = await call<T>(url)
        if (current.current !== url) return
        const crossed = pending > 0 || saves.current.sent !== sent
        if (crossed) setTimeout(() => current.current === url && void load(true, byTheClock), ASK_AGAIN_MS)
        if (crossed && shown.current) return
        shown.current = true
        setData((now) => (byTheClock && now && onReturnOnly ? { ...next, [onReturnOnly]: now[onReturnOnly] } : next))
        setFailure(null)
      } catch (error) {
        if (current.current !== url) return
        setFailure(error instanceof ApiFailure ? error : new ApiFailure(messageOf(error), 0))
      } finally {
        if (current.current === url) setLoading(false)
      }
    },
    [call, saves, url, onReturnOnly],
  )

  useEffect(() => {
    const known = url === first.url ? first.data : null
    current.current = url
    shown.current = known !== null
    setData(known)
    setFailure(null)
    setLoading(url !== null)
    void load(false)
    return () => {
      current.current = null
    }
  }, [url, load, first])

  useEffect(() => {
    if (!refreshMs || !url) return
    const refresh = (byTheClock: boolean) => {
      if (document.visibilityState === "visible") void load(true, byTheClock)
    }
    const timer = refreshMs === Infinity ? undefined : setInterval(refresh, refreshMs, true)
    const onReturn = () => refresh(false)
    document.addEventListener("visibilitychange", onReturn)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onReturn)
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
