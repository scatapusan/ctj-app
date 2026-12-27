"use client"

import { useState } from "react"
import { PinDeclined, useConsole } from "@/components/admin/console"
import type { MemberPatch } from "@/components/admin/people/fields"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { messageOf } from "@/lib/api-client"
import { toast } from "@/lib/toast"

export function MakeMember({ id, name, onChange }: { id: string; name: string; onChange: (patch: MemberPatch) => void }) {
  const { call } = useConsole()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const address = email.trim().toLowerCase()
    setBusy(true)
    setError(null)
    try {
      await call(`/api/admin/members/${id}`, { method: "PATCH", body: { action: "makeMember", email: address } })
      setOpen(false)
      onChange({ email: address, is_guest: false })
      toast.success(`${name} is a member now`, { description: "They can check in with their email." })
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="guest" className="rounded-2xl border-2 border-dashed border-foreground p-4 sm:p-5">
      <h2 id="guest" className="title-md">
        {name} is on file as a guest
      </h2>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">
        As a member they can check in by themselves and sign up for retreats. Their events stay with them.
      </p>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
        Make them a member
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Make ${name} a member`}
        description="They'll use this email to check in, so ask them how it's spelled."
        size="sm"
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Email">
            <Input
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <FormError>{error}</FormError>
          <Button type="submit" className="w-full" busy={busy} busyLabel="Saving" disabled={!email.trim()}>
            Make them a member
          </Button>
        </form>
      </Sheet>
    </section>
  )
}
