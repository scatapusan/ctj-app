"use client"

import { useLayoutEffect, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { messageOf } from "@/lib/api-client"
import { codeSentHere, justSent, type CodeSent } from "@/lib/code-sent"

const ROUTE = "/api/admin/confirm-pin/code"

/**
 * For someone who is signed in: a code to their own email, typed in a dialog.
 *
 * The page may be thrown away while they're in the Gmail app, and the dialog
 * with it. Whenever it opens, it looks for a code that is still on its way.
 */
export function useMyCode(open: boolean) {
  const { email, call, proved } = useConsole()
  const [sent, setSent] = useState<CodeSent | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Before it shows, or the box for the PIN would come up first.
  useLayoutEffect(() => {
    if (!open) return
    const waiting = codeSentHere()
    setSent(waiting?.email === email ? waiting : null)
    setError(null)
  }, [open, email])

  const send = () => call(ROUTE, { method: "POST" })

  return {
    sent,
    sending,
    error,
    setError,
    send,
    /** The first one. After that there's "Send another". */
    async ask() {
      if (sending) return
      setSending(true)
      setError(null)
      try {
        await send()
        setSent(justSent(email))
      } catch (failure) {
        setError(messageOf(failure))
      } finally {
        setSending(false)
      }
    },
    async check(code: string) {
      await call(ROUTE, { method: "PUT", body: { code } })
      setSent(null)
      proved({ mayChoosePin: true })
    },
  }
}
