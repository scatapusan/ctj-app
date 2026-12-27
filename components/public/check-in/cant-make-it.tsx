"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import type { KnownPerson } from "@/lib/api-types"
import { toast } from "@/lib/toast"

/**
 * For whoever said "I'm coming" and is still at home when the doors have opened.
 * Without it the only button asks if they're here. As before the day: one quiet
 * tap, no reason asked, and nobody is told.
 */
export function CantMakeIt({ eventId, person, named = false }: { eventId: string; person: KnownPerson; /** One of several on this phone. */ named?: boolean }) {
  const [state, setState] = useState<"ready" | "busy" | "told">("ready")
  if (person.state !== "registered" || state === "told") return null
  async function tell() {
    if (state === "busy") return
    setState("busy")
    try {
      await api("/api/attend/going", { method: "POST", body: { eventId, memberIds: [person.id], going: false } })
      toast.success(`Got it. ${person.firstName} isn't coming.`, { description: "If plans change, just come." })
      setState("told")
    } catch (error) {
      toast.error(messageOf(error))
      setState("ready")
    }
  }
  return (
    <Button variant="ghost" size="sm" className="w-full whitespace-normal [overflow-wrap:anywhere]" busy={state === "busy"} busyLabel="One moment" onClick={tell}>
      {named ? `${person.firstName} can't make it after all` : "I can't make it after all"}
    </Button>
  )
}
