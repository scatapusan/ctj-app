"use client"

import { Fragment, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { EditSheet } from "@/components/admin/people/edit-sheet"
import {
  canEdit,
  facebookUrl,
  FIELDS,
  fieldsFor,
  fieldsIn,
  groupLabel,
  GROUPS,
  isAboutDiscipleship,
  valueOf,
  type DetailField,
  type DetailKey,
  type FieldGroup,
  type MemberPatch,
} from "@/components/admin/people/fields"
import { Button } from "@/components/ui/button"
import type { PersonDetail } from "@/lib/api-types"
import { isDay, longDay } from "@/lib/manila"
import { dialable, formatMobile } from "@/lib/mobile"

/** Three boxes to edit, but one line to read. */
const NAMES: DetailKey[] = ["first_name", "middle_name", "last_name"]

/** What's on file, in groups. Empty lines are left out and gathered behind "Add details". */
export function Details({ id, detail, onChange }: { id: string; detail: PersonDetail; onChange: (patch: MemberPatch) => void }) {
  const { isAdmin } = useConsole()
  const { member, minor } = detail
  const [editing, setEditing] = useState<FieldGroup | "empty" | null>(null)

  const filled = (field: DetailField) => valueOf(member, field.key) !== ""
  const here = (field: DetailField) => detail.discipling === null || !isAboutDiscipleship(field)
  const empty = fieldsFor(member, FIELDS).filter((field) => here(field) && !filled(field) && canEdit(field, isAdmin))

  return (
    <section aria-labelledby="details" className="panel p-4 sm:p-5">
      <h2 id="details" className="title-lg">
        Details
      </h2>
      <div className="mt-2 divide-y-2 divide-muted">
        {GROUPS.map(({ key: group }) => {
          const fields = fieldsIn(group).filter(here)
          const shown = fields.filter(filled)
          if (shown.length === 0) return null
          const label = groupLabel(group, minor)
          return (
            <div key={group} className="py-3 first:pt-0">
              <div className="flex min-h-11 items-center justify-between gap-3">
                <h3 className="title-md">{label}</h3>
                {fields.some((field) => canEdit(field, isAdmin)) && (
                  <Button variant="link" size="sm" className="px-0" aria-label={`Edit ${label.toLowerCase()}`} onClick={() => setEditing(group)}>
                    Edit
                  </Button>
                )}
              </div>
              <dl className="space-y-2">
                {group === "about" && (
                  <Line label="Name">{[member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ")}</Line>
                )}
                {shown
                  .filter(({ key }) => !NAMES.includes(key))
                  .map((field) => (
                    <Line key={field.key} label={field.label}>
                      <Value field={field} text={valueOf(member, field.key)} minor={minor} />
                    </Line>
                  ))}
              </dl>
            </div>
          )
        })}
      </div>
      {empty.length > 0 && (
        <Button variant="outline" className="mt-1 w-full border-dashed" onClick={() => setEditing("empty")}>
          Add details
        </Button>
      )}
      <EditSheet
        id={id}
        detail={detail}
        open={editing !== null}
        title={editing === "empty" || editing === null ? "Add details" : groupLabel(editing, minor)}
        description={editing === "empty" ? "Fill in what you know. The rest can wait." : undefined}
        fields={editing === "empty" ? empty : editing ? fieldsFor(member, fieldsIn(editing).filter(here)) : []}
        onClose={() => setEditing(null)}
        onChange={onChange}
      />
    </section>
  )
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    // With very big letters there's no room for both side by side, and the words go under their label.
    <div className="flex flex-wrap items-baseline gap-x-3">
      <dt className="w-[5.5rem] text-sm leading-snug text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 basis-[7rem] whitespace-pre-line break-words font-bold leading-snug">{children}</dd>
    </div>
  )
}

/** Let an address wrap after the @ or a slash, not one letter before the end. */
const breakable = (text: string) =>
  (text.match(/[^@/]*[@/]|[^@/]+/g) ?? []).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ))

function Value({ field, text, minor }: { field: DetailField; text: string; minor: boolean }) {
  if (field.kind === "phone") {
    const tel = dialable(text)
    // A minor's own number is under Reach out, marked for emergencies.
    if (!tel || (minor && field.key === "contact_number")) return <span className="tabular-nums">{formatMobile(text)}</span>
    return (
      <a href={`tel:${tel}`} className="link py-2.5 tabular-nums">
        {formatMobile(text)}
      </a>
    )
  }
  if (field.kind === "facebook") {
    // Leaders write to a minor's parents, so a minor's profile isn't a link either.
    const url = minor ? null : facebookUrl(text)
    const short = breakable(text.replace(/^https?:\/\/(www\.)?/i, ""))
    if (!url) return short
    return (
      <a href={url} target="_blank" rel="noreferrer" className="link break-words py-2.5">
        {short}
      </a>
    )
  }
  if (field.key === "email") return breakable(text)
  if ((field.kind === "birthday" || field.kind === "date") && isDay(text)) return longDay(text)
  return text
}
