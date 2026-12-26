"use client"

import { readingOf } from "@/components/admin/disciples/changes"
import { LifelineCard } from "@/components/admin/disciples/lifeline-card"
import { LifelineTonight } from "@/components/admin/disciples/lifeline-tonight"
import type { useWeMet } from "@/components/admin/disciples/use-we-met"
import { Button } from "@/components/ui/button"
import type { DisciplesResponse, LifelineWithMeetings } from "@/lib/api-types"
import { meetsOn } from "@/lib/discipling-rules"

/** A Lifeline this leader leads: large on the day it meets, and a card on the others. */
export function MyLifeline({
  lifeline,
  data,
  origin,
  weMet,
}: {
  lifeline: LifelineWithMeetings
  data: DisciplesResponse
  origin: string
  weMet: ReturnType<typeof useWeMet>["open"]
}) {
  const { today } = data
  const { id, name } = lifeline
  if (!meetsOn(lifeline, today)) {
    return (
      <LifelineCard lifeline={lifeline} data={data}>
        <Button variant="outline" size="sm" onClick={() => weMet({ lifelineId: id })} aria-haspopup="dialog" aria-label={`We met: ${name}`}>
          We met
        </Button>
      </LifelineCard>
    )
  }
  const met = lifeline.met.find((one) => one.day === today) ?? null
  const { study, own } = readingOf(lifeline, data)
  return (
    <LifelineTonight
      lifeline={{ ...lifeline, study, ownStudy: own, met }}
      today={today}
      origin={origin}
      onWeMet={() => weMet({ lifelineId: id })}
      onChange={() => met && weMet({ earlier: met })}
    />
  )
}
