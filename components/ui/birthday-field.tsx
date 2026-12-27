"use client"

import * as React from "react"

import { fieldClass } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { isDay, manilaDay, parseDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

function partsOf(value: string) {
  const date = parseDay(value)
  return date
    ? { day: String(date.getUTCDate()), month: String(date.getUTCMonth() + 1), year: String(date.getUTCFullYear()) }
    : { day: "", month: "", year: "" }
}

interface BirthdayFieldProps {
  label?: string
  optional?: boolean
  hint?: React.ReactNode
  error?: string | null
  /** 'yyyy-mm-dd', or '' while it isn't a whole date yet. */
  value: string
  /**
   * `unfinished` is true when something is typed but it isn't a date yet, so a
   * form can say "finish your birthday" instead of quietly dropping it.
   */
  onChange: (value: string, unfinished: boolean) => void
  disabled?: boolean
  className?: string
}

/**
 * A birthday as people write one: day, month, year.
 *
 * The browser's own date picker opens on this month and makes a 25-year-old tap
 * back three hundred times, or hides the year behind a title nobody presses.
 */
export function BirthdayField({ label = "Birthday", optional, hint, error, value, onChange, disabled, className }: BirthdayFieldProps) {
  const id = React.useId()
  const [parts, setParts] = React.useState(() => partsOf(value))
  const [left, setLeft] = React.useState(false)

  // Filled in from outside, such as a saved draft.
  const lastSent = React.useRef(value)
  React.useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value
      setParts(partsOf(value))
    }
  }, [value])

  const complete = parts.day !== "" && parts.month !== "" && parts.year.length === 4
  const typed = `${parts.year}-${parts.month.padStart(2, "0")}-${parts.day.padStart(2, "0")}`
  const problem = !complete
    ? null
    : !isDay(typed)
      ? "That date doesn't exist. Check the day."
      : typed > manilaDay() || Number(parts.year) < 1900
        ? "Check the year."
        : null

  function change(patch: Partial<typeof parts>) {
    const next = { ...parts, ...patch }
    setParts(next)
    const day = `${next.year}-${next.month.padStart(2, "0")}-${next.day.padStart(2, "0")}`
    const whole = next.year.length === 4 && isDay(day) && day <= manilaDay() && Number(next.year) >= 1900
    lastSent.current = whole ? day : ""
    onChange(lastSent.current, !whole && Boolean(next.day || next.month || next.year))
  }

  // A date that doesn't exist says more than the form can, which only knows that there isn't one yet.
  const shown = (left || error ? problem : null) ?? error
  const describedBy = [shown ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined
  const common = { disabled, "aria-describedby": describedBy, "aria-invalid": shown ? true : undefined }
  const digits = (text: string, max: number) => text.replace(/\D/g, "").slice(0, max)

  return (
    <fieldset
      className={cn("min-w-0 space-y-1.5", className)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setLeft(true)}
    >
      <legend className="mb-1.5 text-[0.9375rem] font-bold">
        {label}
        {optional && <span className="font-semibold text-muted-foreground"> (optional)</span>}
      </legend>
      {/* On one line, except for whoever has very big letters. */}
      <div className="flex flex-wrap gap-1.5 min-[22.5em]:gap-2">
        <input
          aria-label="Day"
          placeholder="Day"
          inputMode="numeric"
          autoComplete="bday-day"
          value={parts.day}
          onChange={(event) => change({ day: digits(event.target.value, 2) })}
          className={cn(fieldClass, "h-[52px] w-[3.5rem] px-2 text-center tabular-nums min-[22.5em]:w-[4.25rem]")}
          {...common}
        />
        <div className="min-w-0 flex-1 basis-[7rem]">
          <NativeSelect
            aria-label="Month"
            autoComplete="bday-month"
            value={parts.month}
            onChange={(event) => change({ month: event.target.value })}
            className={cn("pl-3 pr-8", !parts.month && "font-medium text-muted-foreground")}
            {...common}
          >
            <option value="">Month</option>
            {MONTHS.map((month, i) => (
              <option key={month} value={String(i + 1)}>
                {month}
              </option>
            ))}
          </NativeSelect>
        </div>
        <input
          aria-label="Year"
          placeholder="Year"
          inputMode="numeric"
          autoComplete="bday-year"
          value={parts.year}
          onChange={(event) => change({ year: digits(event.target.value, 4) })}
          className={cn(fieldClass, "h-[52px] w-[4.5rem] px-2 text-center tabular-nums min-[22.5em]:w-[5.5rem]")}
          {...common}
        />
      </div>
      {shown && (
        <p id={`${id}-error`} className="text-sm font-bold text-destructive">
          {shown}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </fieldset>
  )
}
