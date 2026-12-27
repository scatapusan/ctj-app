"use client"

import { useRef, useState } from "react"
import { PinDeclined, useConsole } from "@/components/admin/console"
import type { MemberPatch } from "@/components/admin/people/fields"
import { Lace } from "@/components/brand/lace"
import { SwitchRow } from "@/components/ui/switch"
import { messageOf } from "@/lib/api-client"
import type { PersonDetail } from "@/lib/api-types"
import { SEMINARS, type MilestoneKey } from "@/lib/insights"
import { toast } from "@/lib/toast"

/**
 * Seminars and baptism. One tap, no questions, with an Undo: recording twelve
 * people after a Fresh Start weekend shouldn't take twelve confirmations.
 */
export function Milestones({
  id,
  name,
  member,
  onChange,
}: {
  id: string
  name: string
  member: PersonDetail["member"]
  onChange: (patch: MemberPatch) => void
}) {
  const { call } = useConsole()
  // A second tap on the same one waits for the first, or the replies could land in the wrong order.
  const saving = useRef(new Set<MilestoneKey>())
  const [taps, setTaps] = useState(0)

  async function record(milestone: MilestoneKey, label: string, value: boolean, undoing = false) {
    if (saving.current.has(milestone)) return
    saving.current.add(milestone)
    onChange({ [milestone]: value })
    setTaps((n) => n + 1)
    try {
      await call(`/api/admin/members/${id}`, { method: "PATCH", body: { action: "setMilestone", milestone, value } })
      if (undoing) toast.success(`Undone for ${name}`)
      else {
        toast.success(value ? `${label} recorded for ${name}` : `${label} record removed for ${name}`, {
          action: { label: "Undo", onClick: () => void record(milestone, label, !value, true) },
        })
      }
    } catch (failure) {
      onChange({ [milestone]: !value })
      if (!(failure instanceof PinDeclined)) {
        toast.error(`${label} wasn't saved for ${name}`, { description: messageOf(failure) })
      }
    } finally {
      saving.current.delete(milestone)
    }
  }

  return (
    <section aria-labelledby="seminars" className="panel p-4 sm:p-5">
      <h2 id="seminars" className="title-lg">
        Seminars
      </h2>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">
        {SEMINARS.some(({ key }) => member[key]) ? "Tap one to record it." : "No record yet. Tap one to record it."}
      </p>
      <div className="relative mt-2 max-w-lg">
        <div aria-hidden="true">
          <Lace key={taps} animate={taps > 0} steps={SEMINARS.map(({ key, label }) => ({ label, done: member[key] }))} />
        </div>
        <div className="absolute -inset-y-1 inset-x-0 grid grid-cols-4">
          {SEMINARS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={member[key]}
              onClick={() => void record(key, label, !member[key])}
              className="rounded-xl border-2 border-transparent [@media(hover:hover)]:hover:border-border"
            >
              <span className="sr-only">
                {label}, {member[key] ? "recorded" : "no record yet"}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 border-t-2 border-muted pt-2">
        <SwitchRow
          label="Baptized in water"
          hint={member.baptized_in_water ? "Recorded" : "No record yet"}
          checked={member.baptized_in_water}
          onCheckedChange={(value) => void record("baptized_in_water", "Baptism", value)}
        />
      </div>
    </section>
  )
}
