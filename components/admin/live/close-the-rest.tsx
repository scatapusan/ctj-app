"use client"

import { useCallback, useEffect, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { tellTheOtherTabs } from "@/components/admin/live/other-tabs"
import { LoadError } from "@/components/ui/load-error"
import { messageOf } from "@/lib/api-client"

/**
 * The big screen stands in front of the whole hall, and its leader is at the
 * door. "Close" used to be three taps from a child's address. So before it
 * opens, everything else in this browser closes until somebody types a PIN.
 */
export function CloseTheRest() {
  const { call } = useConsole()
  const [error, setError] = useState<string | null>(null)
  const close = useCallback(async () => {
    setError(null)
    try {
      await call("/api/admin/screen", { method: "POST" })
      tellTheOtherTabs()
      // Loaded afresh, so that nothing the console still remembers is one Back away.
      window.location.reload()
    } catch (failure) {
      setError(messageOf(failure))
    }
  }, [call])
  useEffect(() => void close(), [close])

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <h1 className="title-xl mb-5">Big screen</h1>
      {error ? <LoadError message={error} onRetry={() => void close()} /> : <p role="status">Opening it</p>}
    </main>
  )
}
