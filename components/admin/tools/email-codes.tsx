"use client"

import { useState } from "react"
import { PinDeclined, useConsole, useLeaderData } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { LoadError } from "@/components/ui/load-error"
import { Loading } from "@/components/ui/skeleton"
import { messageOf } from "@/lib/api-client"
import type { MailStatus } from "@/lib/mail"

const STEPS = "docs/update-december-2026.md, with the app's code, under “Let leaders sign in with a code”"

/** Whether leaders can sign in with a code, and a way to try it on a quiet day instead of at the door. */
export function EmailCodes() {
  const { data, error, reload } = useLeaderData<MailStatus>("/api/admin/mail")
  if (!data) return error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading whether codes are on" rows={1} />
  if (data.on) return <SendTest from={data.from!} />
  return (
    <div className="space-y-3 text-[0.9375rem]">
      <p>
        <strong className="font-extrabold">Off.</strong> Leaders sign in with a PIN. With codes, nobody has to remember one: they type
        their email, and we send them six digits.
      </p>
      {data.missing ? (
        <p>
          It&apos;s half set up. <strong className="break-words font-extrabold">{data.missing}</strong> isn&apos;t in Vercel yet. Add it, then
          deploy again.
        </p>
      ) : (
        <p>It takes about ten minutes to set up, once. The steps are in {STEPS}.</p>
      )}
    </div>
  )
}

function SendTest({ from }: { from: string }) {
  const { call } = useConsole()
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    setBusy(true)
    setSentTo(null)
    setError(null)
    try {
      setSentTo((await call<{ to: string }>("/api/admin/mail", { method: "POST" })).to)
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3.5">
      <p className="break-words text-[0.9375rem]">
        <strong className="font-extrabold">On.</strong> Leaders can sign in with a code we send to their email. It comes from {from}.
      </p>
      <FormError>{error}</FormError>
      {error && (
        <p className="text-[0.9375rem]">
          Until it works, leaders can sign in with their PIN. The steps are in {STEPS}.
        </p>
      )}
      <p role="status" className="break-words rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-bold empty:hidden">
        {sentTo && `Sent to ${sentTo}. It should be there in a minute. If it isn't, look in Spam.`}
      </p>
      <Button variant="outline" onClick={send} busy={busy} busyLabel="Sending">
        Send a test to my email
      </Button>
    </div>
  )
}
