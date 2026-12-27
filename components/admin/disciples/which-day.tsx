"use client"

import { useState } from "react"
import { dayWithWeekday } from "@/components/admin/events/planning"
import { FilterChips } from "@/components/ui/choice"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Lifeline } from "@/lib/api-types"
import { nextMeets } from "@/lib/discipling-rules"
import { addDays, daysBetween, isDay, shortDay, weekday } from "@/lib/manila"

/** Today, and the last time they should have met. One on one that can be any day, so it's yesterday. */
function likelyDays(lifeline: Lifeline | null, today: string): string[] {
  const usual = lifeline && nextMeets(lifeline, today)
  return [today, addDays(usual ?? today, usual ? -7 : -1)]
}

function dayName(day: string, today: string): string {
  const ago = daysBetween(day, today)
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : `${weekday(day, "short")}, ${shortDay(day, today)}`
}

export function WhichDay({
  value,
  lifeline,
  who,
  today,
  onChange,
}: {
  value: string
  /** Null for one on one. */
  lifeline: Lifeline | null
  who: "you" | "they"
  today: string
  onChange: (day: string) => void
}) {
  const days = likelyDays(lifeline, today)
  const [other, setOther] = useState(!days.includes(value))
  return (
    <section aria-labelledby="which-day">
      <h3 id="which-day" className="mb-1 text-[0.9375rem] font-bold">
        Which day?
      </h3>
      <FilterChips
        label="Which day?"
        className="flex-wrap"
        value={other ? "other" : value}
        onChange={(next) => {
          setOther(next === "other")
          if (next !== "other") onChange(next)
        }}
        options={[...days.map((day) => ({ value: day, label: dayName(day, today) })), { value: "other", label: "Other day" }]}
      />
      {other && (
        <Field label={`The day ${who} met`} className="mt-3" hint={isDay(value) ? dayWithWeekday(value) : undefined}>
          <Input type="date" max={today} value={value} onChange={(event) => onChange(event.target.value)} className="tabular-nums" />
        </Field>
      )}
    </section>
  )
}
