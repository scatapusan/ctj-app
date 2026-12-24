"use client"

import { useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole, useLeaderData } from "@/components/admin/console"
import { callName, PersonName } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ChoiceGroup } from "@/components/ui/choice"
import { FormError } from "@/components/ui/field"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading } from "@/components/ui/skeleton"
import { GroupTag } from "@/components/ui/tag"
import { messageOf } from "@/lib/api-client"
import type { ConsoleEvent, DoorResponse } from "@/lib/api-types"
import { SEMINARS, type SeminarKey } from "@/lib/insights"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`

/** One seminar, for everyone who was there, in one go. */
export function SeminarSheet({ event, onClose }: { event: ConsoleEvent; onClose: () => void }) {
  const { call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const { data, error: loadError, reload } = useLeaderData<DoorResponse>(`/api/admin/checkin?eventId=${event.id}`)
  const [seminar, setSeminar] = useState<SeminarKey | null>(null)
  // Who to leave out, not who to include: everyone on the list starts ticked.
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set())
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const present = (data?.people ?? [])
    .filter((person) => person.state === "attended")
    .sort((a, b) => callName(a).localeCompare(callName(b)))
  const chosen = present.filter((person) => !left.has(person.memberId))
  const label = SEMINARS.find((one) => one.key === seminar)?.label

  function toggle(memberId: string) {
    setLeft((now) => {
      const next = new Set(now)
      if (!next.delete(memberId)) next.add(memberId)
      return next
    })
  }

  async function record() {
    if (busy) return
    setError(null)
    if (!label) {
      setError("Pick which seminar it was.")
      return
    }
    // The sheet steps aside for the question: it would pull focus back to itself.
    setAsking(true)
    const yes = await confirm({
      title: `Record ${label} for ${people(chosen.length)}?`,
      body: "It goes on each person's own page. Anyone who already has it stays as they are.",
      confirmLabel: `Record ${label}`,
      tone: "default",
    })
    setAsking(false)
    if (!yes) return

    setBusy(true)
    try {
      const { recorded, already } = await call<{ recorded: number; already: number }>(`/api/admin/events/${event.id}/seminar`, {
        method: "POST",
        body: { seminar, memberIds: chosen.map((person) => person.memberId) },
      })
      toast.success(recorded > 0 ? `${label} recorded for ${people(recorded)}` : "Nothing to add", {
        description: already > 0 ? `${people(already)} already had it.` : undefined,
      })
      onClose()
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
      setBusy(false)
    }
  }

  return (
    <>
      <Sheet
        open={!asking}
        onClose={() => !busy && onClose()}
        title="Record a seminar"
        description={`For the people who were at ${event.name}.`}
        footer={
          present.length > 0 && (
            <div className="space-y-2.5">
              <FormError>{error}</FormError>
              <Button size="lg" className="w-full" onClick={record} busy={busy} busyLabel="Recording" disabled={chosen.length === 0}>
                {chosen.length === 0 ? "Tick at least one person" : `Record for ${people(chosen.length)}`}
              </Button>
            </div>
          )
        }
      >
        <div className="space-y-5 pt-1">
          <ChoiceGroup
            legend="Which one?"
            columns={2}
            value={seminar}
            onChange={(value) => {
              setSeminar(value)
              setError(null)
            }}
            options={SEMINARS.map(({ key, label }) => ({ value: key, label }))}
          />
          {!data && loadError && <LoadError message={loadError} onRetry={reload} />}
          {!data && !loadError && <Loading label="Loading who was there" />}
          {data && present.length === 0 && <p className="text-muted-foreground">Nobody is on this list yet.</p>}
          {present.length > 0 && (
            <fieldset>
              <legend className="text-[15px] font-bold">Who was there</legend>
              <p className="mb-2.5 text-sm text-muted-foreground">Untick anyone who left early or didn&apos;t finish.</p>
              <ul className="space-y-2">
                {present.map((person) => {
                  const on = !left.has(person.memberId)
                  return (
                    <li key={person.memberId}>
                      <label
                        className={cn(
                          "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 bg-card px-3.5 py-2",
                          on ? "border-foreground" : "border-dashed border-border",
                        )}
                      >
                        <Checkbox checked={on} onCheckedChange={() => toggle(person.memberId)} />
                        <PersonName person={person} className="min-w-0 flex-1 break-words" />
                        <GroupTag group={person.group} core={person.core} />
                      </label>
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          )}
        </div>
      </Sheet>
      {confirmDialog}
    </>
  )
}
