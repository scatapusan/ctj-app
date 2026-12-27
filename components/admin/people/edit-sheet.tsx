"use client"

import { useId, useState } from "react"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { canEdit, groupLabel, GROUPS, valueOf, type DetailField, type DetailKey, type MemberPatch } from "@/components/admin/people/fields"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Sheet } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { messageOf } from "@/lib/api-client"
import type { PersonDetail } from "@/lib/api-types"
import { treatAsMinor } from "@/lib/insights"
import { ageOn, isDay, longDay } from "@/lib/manila"
import { numberProblem } from "@/lib/mobile"
import { toast } from "@/lib/toast"
import { isEmail } from "@/lib/validate"

const KEYBOARD = {
  phone: { type: "tel", inputMode: "tel" },
  email: { type: "email", inputMode: "email", autoCapitalize: "none" },
  text: { type: "text" },
} as const

interface EditProps {
  id: string
  detail: PersonDetail
  fields: DetailField[]
  onClose: () => void
  onChange: (patch: MemberPatch) => void
}

/** Correct or fill in a few details. Only what changed is sent. */
export function EditSheet({
  open,
  title,
  description,
  ...props
}: EditProps & { open: boolean; title: string; description?: string }) {
  return (
    // A tap beside the sheet must not throw away what's typed. Cancel does that.
    <Sheet open={open} onClose={props.onClose} title={title} description={description} dismissible={false}>
      <EditForm {...props} />
    </Sheet>
  )
}

function EditForm({ id, detail, fields, onClose, onChange }: EditProps) {
  const { call, isAdmin } = useConsole()
  const { member, minor } = detail
  const formId = useId()
  // Taken once, as it opened. A refresh behind the sheet doesn't touch what's being typed.
  const [values, setValues] = useState<Partial<Record<DetailKey, string>>>(() =>
    Object.fromEntries(fields.map(({ key }) => [key, valueOf(member, key)])),
  )
  const [shown] = useState(fields)
  const [unfinishedBirthday, setUnfinishedBirthday] = useState(false)
  const [problems, setProblems] = useState<Partial<Record<DetailKey, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const groups = GROUPS.map(({ key }) => ({ key, fields: shown.filter((field) => field.group === key) })).filter(
    (group) => group.fields.length > 0,
  )
  const locked = shown.some((field) => field.edit === "admin" && !isAdmin)

  function set(key: DetailKey, value: string) {
    setValues((now) => ({ ...now, [key]: value }))
    setProblems((now) => ({ ...now, [key]: undefined }))
  }

  function check(): { changes: MemberPatch; found: Partial<Record<DetailKey, string>> } {
    const changes: MemberPatch = {}
    const found: Partial<Record<DetailKey, string>> = {}
    for (const field of shown) {
      if (!canEdit(field, isAdmin)) continue
      const value = (values[field.key] ?? "").trim()
      if (field.kind === "birthday" && unfinishedBirthday) found[field.key] = "Finish the birthday, or clear all three boxes."
      if (value === valueOf(member, field.key)) continue
      if (field.required && !value) found[field.key] = `${field.label} can't be empty.`
      // Only a changed one. One that was saved badly long ago mustn't stop anything else from being fixed.
      const wrongNumber = field.kind === "phone" && numberProblem(value, { cellphoneOnly: field.key === "contact_number" })
      if (wrongNumber) found[field.key] = wrongNumber
      if (field.kind === "email" && value && !isEmail(value)) found[field.key] = "Check the email address."
      Object.assign(changes, { [field.key]: value || null })
    }
    return { changes, found }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const { changes, found } = check()
    setProblems(found)
    setError(null)
    const firstWrong = shown.find(({ key }) => found[key])
    if (firstWrong) {
      const box = document.getElementById(`${formId}-${firstWrong.key}`)
      ;(box?.matches("input, textarea, select") ? box : box?.querySelector("input"))?.focus()
      return
    }
    if (Object.keys(changes).length === 0) return onClose()
    setBusy(true)
    try {
      await call(`/api/admin/members/${id}`, { method: "PATCH", body: { action: "updateDetails", fields: changes } })
      onChange(changes)
      toast.success("Changes saved")
      onClose()
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
      setBusy(false)
    }
  }

  function control(field: DetailField) {
    const value = values[field.key] ?? ""
    const inputId = `${formId}-${field.key}`
    if (!canEdit(field, isAdmin)) {
      if (!value) return null
      return (
        <div key={field.key}>
          <p className="text-[0.9375rem] font-bold">{field.label}</p>
          <p className="break-words text-muted-foreground">{field.kind === "date" && isDay(value) ? longDay(value) : value}</p>
        </div>
      )
    }
    if (field.kind === "birthday") {
      return (
        <div key={field.key} id={inputId}>
          <BirthdayField
            value={value}
            error={problems[field.key]}
            onChange={(next, unfinished) => {
              set(field.key, next)
              setUnfinishedBirthday(unfinished)
            }}
          />
          {/* Always there, so a screen reader hears it when it fills in. */}
          <p aria-live="polite" className="mt-1.5 text-sm text-muted-foreground">
            {value !== valueOf(member, field.key) && (
              <BirthdayMeans birthdate={value || null} wasMinor={minor} wasKnown={detail.age !== null} />
            )}
          </p>
        </div>
      )
    }
    const common = {
      id: inputId,
      value,
      autoComplete: "off",
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(field.key, event.target.value),
    }
    return (
      <Field key={field.key} label={field.label} hint={field.hint} error={problems[field.key]}>
        {field.kind === "long" ? (
          <Textarea {...common} />
        ) : field.kind === "gender" ? (
          <NativeSelect {...common}>
            <option value="">Not saved</option>
            {[...new Set(["Female", "Male", value].filter(Boolean))].map((gender) => (
              <option key={gender}>{gender}</option>
            ))}
          </NativeSelect>
        ) : (
          <Input {...common} {...KEYBOARD[field.kind === "phone" || field.kind === "email" ? field.kind : "text"]} />
        )}
      </Field>
    )
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.key} className="space-y-4">
            {groups.length > 1 && <h3 className="title-md border-t-2 border-muted pt-4">{groupLabel(group.key, minor)}</h3>}
            {group.fields.map(control)}
          </div>
        ))}
        {locked && <p className="text-sm text-muted-foreground">Only an admin can change the rest.</p>}
      </div>
      <div className="sticky -bottom-5 -mx-5 -mb-5 mt-5 space-y-3 border-t-2 sm:rounded-b-[18px] border-foreground bg-background px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
        <FormError>{error}</FormError>
        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" busy={busy} busyLabel="Saving">
            Save changes
          </Button>
        </div>
      </div>
    </form>
  )
}

/** Eighteen changes who a leader may message, so say so before it is saved. */
function BirthdayMeans({ birthdate, wasMinor, wasKnown }: { birthdate: string | null; wasMinor: boolean; wasKnown: boolean }) {
  const age = ageOn(birthdate)
  const minor = treatAsMinor(birthdate)
  const crossed = age !== null && minor !== wasMinor
  return (
    <>
      {age === null
        ? wasKnown && "With no birthday, we treat them as under 18: messages go to a parent or guardian."
        : `That makes them ${age}.`}
      {crossed && (
        <strong className="font-extrabold text-foreground">
          {minor ? " Under 18, so messages will go to a parent or guardian." : " Messages and calls will go to them, not to a parent or guardian."}
        </strong>
      )}
    </>
  )
}
