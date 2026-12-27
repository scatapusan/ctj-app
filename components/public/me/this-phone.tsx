"use client"

import { useState } from "react"
import { Forget } from "@/components/public/check-in/forget"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import { toast } from "@/lib/toast"

/**
 * Whoever opens this every week shouldn't have to type their email first. It
 * only remembers who they are. Their PIN is still asked for.
 */
export function ThisPhone({
  memberId,
  remembered,
  onRemembered,
  onForgotten,
}: {
  memberId: string
  remembered: boolean
  onRemembered: () => void
  onForgotten: () => void
}) {
  const [busy, setBusy] = useState(false)

  async function remember() {
    setBusy(true)
    try {
      await api("/api/attend/remember", { method: "POST", body: { memberIds: [memberId] } })
      onRemembered()
    } catch (failure) {
      toast.error(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="this-phone" className="mt-3 rounded-2xl border-2 border-foreground bg-card px-4 py-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id="this-phone" className="title-md">
          This phone
        </h3>
        {!remembered && (
          <Button variant="outline" size="sm" busy={busy} busyLabel="One moment" onClick={remember}>
            Remember me
          </Button>
        )}
      </div>
      <p role="status" className="text-[0.9375rem] text-muted-foreground">
        {remembered ? "It remembers you, so you only need your PIN next time." : "If it's yours, let it remember you. Then you only need your PIN next time."}
      </p>
      {remembered && <Forget ids={[memberId]} onForgotten={onForgotten} />}
    </section>
  )
}
