"use client"

import { useId, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { personIn, withNewLifeline, type Change } from "@/components/admin/disciples/changes"
import { Chosen } from "@/components/admin/disciples/lesson"
import { ChooseDiscipler } from "@/components/admin/disciples/choose"
import { theNames } from "@/components/admin/disciples/words"
import { callName, PersonLine } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Sheet } from "@/components/ui/sheet"
import { messageOf } from "@/lib/api-client"
import type { DisciplePerson, DisciplesResponse, Lifeline } from "@/lib/api-types"
import { WEEKDAYS } from "@/lib/discipling-rules"
import { newId } from "@/lib/new-id"

/** What the form holds: text, as in its boxes. */
interface Draft {
  name: string
  day: string
  startTime: string
  place: string
}

type WhenAndWhere = Pick<Lifeline, "name" | "day" | "startTime" | "place">

const toValues = ({ name, day, startTime, place }: Draft): WhenAndWhere => ({
  name: name.trim(),
  day: day === "" ? null : Number(day),
  startTime: startTime || null,
  place: place.trim() || null,
})
const toDraft = ({ name, day, startTime, place }: WhenAndWhere): Draft => ({
  name,
  day: day === null ? "" : String(day),
  startTime: startTime?.slice(0, 5) ?? "",
  place: place ?? "",
})

/** "Paolo's Lifeline", and "Jonas' Lifeline". */
const named = (leader: DisciplePerson) => `${callName(leader)}${callName(leader).endsWith("s") ? "'" : "'s"} Lifeline`

/** The boxes, for a new Lifeline and for changing one. */
function Fields({ draft, set, id, nameError }: { draft: Draft; set: (patch: Partial<Draft>) => void; id: string; nameError: string | null }) {
  return (
    <>
      <Field label="Name" error={nameError}>
        <Input id={`${id}-name`} value={draft.name} onChange={(event) => set({ name: event.target.value })} maxLength={80} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-two gap-3">
        <Field label="Day">
          <NativeSelect value={draft.day} onChange={(event) => set({ day: event.target.value })}>
            <option value="">No set day</option>
            {WEEKDAYS.map((day, i) => (
              <option key={day} value={i}>
                {day}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Time" optional>
          <Input type="time" value={draft.startTime} onChange={(event) => set({ startTime: event.target.value })} className="tabular-nums" />
        </Field>
      </div>
      <Field label="Place" optional>
        <Input value={draft.place} onChange={(event) => set({ place: event.target.value })} maxLength={160} autoComplete="off" placeholder="Paolo's house, Concepcion" />
      </Field>
    </>
  )
}

/** Leaving with something typed asks first. */
function useAskBeforeLeaving(typed: boolean, onClose: () => void) {
  const { confirm, confirmDialog } = useConfirm()
  async function close() {
    const leave =
      !typed ||
      (await confirm({ title: "Leave without saving?", body: "What you typed here will be gone.", confirmLabel: "Leave", cancelLabel: "Keep editing" }))
    if (leave) onClose()
  }
  return { close: () => void close(), confirmDialog }
}

/** Start a Lifeline: who leads it, when and where. Who else is in it can be added on its own page. */
export function LifelineForm({
  data,
  change,
  leader: wanted,
  people = [],
  onClose,
  onSaved,
}: {
  data: DisciplesResponse
  change: (apply: Change) => void
  /** Who leads it. Without one, the leader who is starting it. */
  leader?: DisciplePerson
  /** Who is in it from the start. */
  people?: DisciplePerson[]
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { call, memberId } = useConsole()
  const formId = useId()
  // Made with the form, so a second try after a lost reply can't start a second one.
  const [id] = useState(newId)
  const [leader, setLeader] = useState(() => wanted ?? personIn(data, memberId)!)
  const [start, setStart] = useState<Draft>(() => ({ name: named(leader), day: "", startTime: "", place: "" }))
  const [draft, setDraft] = useState(start)
  const [choosing, setChoosing] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { close, confirmDialog } = useAskBeforeLeaving(draft !== start, onClose)

  function choose(person: DisciplePerson) {
    setChoosing(false)
    setLeader(person)
    // The name goes along, unless they've typed one.
    if (draft.name !== start.name) return
    const next = { ...draft, name: named(person) }
    if (draft === start) setStart(next)
    else setStart({ ...start, name: next.name })
    setDraft(next)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setTried(true)
    setError(null)
    if (!draft.name.trim()) return document.getElementById(`${formId}-name`)?.focus()
    setBusy(true)
    const values = toValues(draft)
    const inIt: Lifeline["people"] = [
      { memberId: leader.memberId, role: "leader" },
      ...people.filter((person) => person.memberId !== leader.memberId).map((person) => ({ memberId: person.memberId, role: "member" as const })),
    ]
    try {
      await call("/api/admin/lifelines", { method: "POST", body: { id, ...values, join: inIt } })
      change(withNewLifeline({ id, ...values, studyId: null, active: true, people: inIt }))
      onSaved(id)
    } catch (failure) {
      setError(messageOf(failure))
      setBusy(false)
    }
  }

  if (choosing) return <ChooseDiscipler data={data} title="Who leads it?" leaving={[leader]} onClose={() => setChoosing(false)} onPick={choose} />
  return (
    <>
      <Sheet
        open
        onClose={close}
        title="Start a Lifeline"
        footer={
          <div className="space-y-2.5">
            <FormError>{error}</FormError>
            <Button type="submit" form={formId} size="lg" className="w-full" busy={busy} busyLabel="Saving">
              Start it
            </Button>
          </div>
        }
      >
        <form id={formId} onSubmit={save} noValidate className="space-y-5 pt-1">
          <div>
            <p className="mb-1.5 text-[0.9375rem] font-bold">Who leads it?</p>
            <Chosen onChange={() => setChoosing(true)}>
              <PersonLine person={leader} />
            </Chosen>
          </div>
          <Fields draft={draft} set={(patch) => setDraft({ ...draft, ...patch })} id={formId} nameError={tried && !draft.name.trim() ? "Give it a name." : null} />
          <p className="text-[0.9375rem] text-muted-foreground">
            {people.length > 0 ? `${theNames(people)} will be in it. You can add others next.` : "Next, you can add the people who come."}
          </p>
        </form>
      </Sheet>
      {confirmDialog}
    </>
  )
}

/** Change its name, or when and where it meets. */
export function ChangeLifeline({ lifeline, onSave, onClose }: { lifeline: Lifeline; onSave: (values: Partial<WhenAndWhere>) => void; onClose: () => void }) {
  const formId = useId()
  const [start] = useState(() => toDraft(lifeline))
  const [draft, setDraft] = useState(start)
  const [tried, setTried] = useState(false)
  const { close, confirmDialog } = useAskBeforeLeaving(draft !== start, onClose)

  function save(event: React.FormEvent) {
    event.preventDefault()
    setTried(true)
    if (!draft.name.trim()) return document.getElementById(`${formId}-name`)?.focus()
    // Only what this leader changed: the rest may have been changed by someone else since.
    const values = toValues(draft)
    const changed = (Object.keys(draft) as (keyof Draft)[]).filter((key) => draft[key] !== start[key])
    if (changed.length > 0) onSave(Object.fromEntries(changed.map((key) => [key, values[key]])))
    onClose()
  }

  return (
    <>
      <Sheet
        open
        onClose={close}
        title="When and where"
        footer={
          <Button type="submit" form={formId} size="lg" className="w-full">
            Save
          </Button>
        }
      >
        <form id={formId} onSubmit={save} noValidate className="space-y-5 pt-1">
          <Fields draft={draft} set={(patch) => setDraft({ ...draft, ...patch })} id={formId} nameError={tried && !draft.name.trim() ? "Give it a name." : null} />
        </form>
      </Sheet>
      {confirmDialog}
    </>
  )
}
