"use client"

import { useMemo } from "react"
import { keep, kept, useKept } from "@/lib/bible/on-this-phone"

/** The days someone has read, by plan: {"mark": [1, 2, 5]}. */
type Ticks = Record<string, number[]>

function parse(text: string | null): Ticks {
  try {
    return (JSON.parse(text ?? "{}") as Ticks | null) ?? {}
  } catch {
    return {}
  }
}

export function usePlanTicks(): Ticks {
  const text = useKept("ctj-plans")
  return useMemo(() => parse(text), [text])
}

export function tick(slug: string, day: number, read: boolean) {
  const ticks = parse(kept("ctj-plans"))
  const others = (ticks[slug] ?? []).filter((one) => one !== day)
  keep("ctj-plans", JSON.stringify({ ...ticks, [slug]: read ? [...others, day].sort((a, b) => a - b) : others }))
}

export function startAgain(slug: string) {
  keep("ctj-plans", JSON.stringify({ ...parse(kept("ctj-plans")), [slug]: [] }))
}

/** The first day that isn't ticked after this one, or else the first there is. Null when they've all been read. */
export function nextDay(days: number, ticked: number[], after = 0): number | null {
  const left = Array.from({ length: days }, (_, i) => i + 1).filter((day) => !ticked.includes(day))
  return left.find((day) => day > after) ?? left[0] ?? null
}
