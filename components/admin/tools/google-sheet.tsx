"use client"

import { useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { ApiFailure, messageOf } from "@/lib/api-client"

export function GoogleSheet() {
  const { call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function copy() {
    const yes = await confirm({
      title: "Replace what's in the Google Sheet?",
      body: "Every row in the Members and Attendance tabs is cleared and written again. Notes typed into those two tabs are lost. The only way back is the Sheet's own version history.",
      confirmLabel: "Replace and copy",
    })
    if (!yes) return
    setBusy(true)
    setDone(null)
    setError(null)
    try {
      const { exported } = await call<{ exported: { members: number; attendance: number } }>("/api/sheets/export", {
        method: "POST",
        timeoutMs: 5 * 60_000,
      })
      setDone(`Copied ${exported.members} people and ${exported.attendance} check-ins.`)
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.offline) {
        setError("The connection dropped before it finished. Check the Sheet, then copy again if it looks incomplete.")
      } else if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3.5">
      <p className="text-[15px]">
        Copies everyone and every check-in, replacing the rows in the Members and Attendance tabs. Only people who came are
        listed, not people who signed up and weren&apos;t marked. It can take a minute.
      </p>
      <FormError>{error}</FormError>
      {done && (
        <p role="status" className="rounded-lg bg-secondary px-3.5 py-3 text-[15px] font-bold">
          {done}
        </p>
      )}
      <Button variant="outline" onClick={copy} busy={busy} busyLabel="Copying, keep this open" className="max-w-full">
        Copy everything to the Sheet
      </Button>
      {confirmDialog}
    </div>
  )
}
