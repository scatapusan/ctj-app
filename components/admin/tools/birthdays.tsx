"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FormError } from "@/components/ui/field"
import type { RepairsResponse } from "@/lib/api-types"

export type Imported = RepairsResponse["birthdays"]["people"][number]

/** "1 birthday", "7 birthdays" */
export const count = (many: number, thing: string) => `${many} ${thing}${many === 1 ? "" : "s"}`

const FIRST = 5

/**
 * Which birthdays from the old app are a day early. Everyone starts checked,
 * except people whose details were changed since: theirs may be right already,
 * and moving a right date makes it wrong.
 */
export function Birthdays({
  people,
  busy,
  disabled,
  error,
  onSettle,
}: {
  people: Imported[]
  busy: "move" | "keep" | null
  disabled: boolean
  error: string | null
  /** The people to move a day later. Everyone else is right. */
  onSettle: (late: Imported[]) => void
}) {
  const [late, setLate] = useState(() => new Set(people.filter((one) => !one.edited).map((one) => one.memberId)))
  const [all, setAll] = useState(false)
  const inOrder = [...people].sort((a, b) => Number(a.edited) - Number(b.edited))
  const shown = all ? inOrder : inOrder.slice(0, FIRST)

  function check(memberId: string, on: boolean) {
    const next = new Set(late)
    if (on) next.add(memberId)
    else next.delete(memberId)
    setLate(next)
  }

  return (
    <div>
      <h3 className="title-md">Birthdays that may be a day early</h3>
      <p className="mt-1 text-[15px]">
        {count(people.length, "birthday")} came from the old app, and that copy probably saved each one a day early. Ask two or
        three of these people first. Uncheck anyone whose saved date is right.
      </p>
      <ul className="mt-3.5 divide-y-2 divide-disabled border-y-2 border-disabled">
        {shown.map((person) => (
          <BirthdayRow
            key={person.memberId}
            person={person}
            late={late.has(person.memberId)}
            disabled={disabled}
            onChange={(on) => check(person.memberId, on)}
          />
        ))}
      </ul>
      {shown.length < people.length && (
        <button type="button" onClick={() => setAll(true)} className="link inline-flex min-h-12 items-center text-[15px]">
          Show all {people.length}
        </button>
      )}
      {error && (
        <div className="mt-3.5">
          <FormError>{error}</FormError>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button
          onClick={() => onSettle(people.filter((one) => late.has(one.memberId)))}
          busy={busy === "move"}
          busyLabel="Moving them"
          disabled={late.size === 0 || (disabled && busy !== "move")}
        >
          {late.size === people.length && late.size > 1
            ? `They're a day early, fix all ${late.size}`
            : `Move ${late.size} a day later`}
        </Button>
        <Button
          variant="outline"
          onClick={() => onSettle([])}
          busy={busy === "keep"}
          busyLabel="Saving"
          disabled={disabled && busy !== "keep"}
        >
          They&apos;re right, leave them
        </Button>
      </div>
    </div>
  )
}

function BirthdayRow({
  person: { name, stored, probably, edited },
  late,
  disabled,
  onChange,
}: {
  person: Imported
  late: boolean
  disabled: boolean
  onChange: (late: boolean) => void
}) {
  const id = useId()
  return (
    <li>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 py-2.5 text-[15px] leading-snug">
        <Checkbox id={id} checked={late} disabled={disabled} onCheckedChange={(on) => onChange(on === true)} />
        <span className="min-w-0">
          <span className="block break-words font-extrabold">{name}</span>
          <span className="flex flex-wrap gap-x-1.5 tabular-nums text-muted-foreground [&>span]:whitespace-nowrap">
            <span>Saved as {stored},</span>
            <span>probably {probably}</span>
          </span>
          {edited && <span className="block font-bold">Changed since, so it may be right already</span>}
        </span>
      </label>
    </li>
  )
}
