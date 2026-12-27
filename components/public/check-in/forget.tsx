"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Answer } from "@/components/public/check-in/answer"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import { toast } from "@/lib/toast"

/** "Forget me on this phone", wherever it shows that it knows someone. */
export function Forget({ ids, disabled, onForgotten }: { ids: string[]; disabled?: boolean; onForgotten: (ids: string[]) => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function forget() {
    setBusy(true)
    try {
      await api(`/api/attend/remember?${new URLSearchParams(ids.map((id) => ["memberId", id]))}`, { method: "DELETE" })
      onForgotten(ids)
      // So that coming Back to this page doesn't greet them by name again.
      router.refresh()
    } catch (error) {
      toast.error(messageOf(error))
      setBusy(false)
    }
  }

  return (
    <Button
      variant="link"
      className="self-start justify-self-start px-0 text-[0.9375rem] text-muted-foreground"
      disabled={disabled}
      busy={busy}
      onClick={forget}
    >
      Forget {ids.length > 1 ? "us" : "me"} on this phone
    </Button>
  )
}

/** The same, at the foot of a page that otherwise stays as it is. Nothing at all when the phone knows nobody. */
export function ForgetHere({ ids, onForgotten }: { ids: string[]; onForgotten?: (ids: string[]) => void }) {
  const [forgotten, setForgotten] = useState(false)
  if (forgotten) return <Answer>Done. This phone has forgotten you.</Answer>
  if (ids.length === 0) return null
  return (
    <Forget
      ids={ids}
      onForgotten={() => {
        setForgotten(true)
        onForgotten?.(ids)
      }}
    />
  )
}
