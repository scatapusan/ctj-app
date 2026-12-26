"use client"

import { LifelineTonight } from "@/components/admin/disciples/lifeline-tonight"
import { useDisciples } from "@/components/admin/disciples/use-disciples"
import { useWeMet } from "@/components/admin/disciples/use-we-met"
import type { HomeResponse, Met } from "@/lib/api-types"

/** The Lifelines this leader leads that meet today, with We met right there. */
export function LifelinesToday({
  lifelines,
  today,
  origin,
  onMeeting,
}: {
  lifelines: HomeResponse["lifelinesToday"]
  today: string
  origin: string
  /** A meeting was saved, changed or (null) taken back. */
  onMeeting: (id: string, met: Met | null) => void
}) {
  // Who's in it, so the sheet opens at once.
  const weMet = useWeMet(useDisciples(), onMeeting)
  return (
    <section aria-labelledby="lifelines-today" className="min-w-0">
      <h2 id="lifelines-today" className="sr-only">
        Your Lifeline today
      </h2>
      <ul className="space-y-3">
        {lifelines.map((lifeline) => (
          <li key={lifeline.id}>
            <LifelineTonight
              lifeline={lifeline}
              today={today}
              origin={origin}
              onWeMet={() => weMet.open({ lifelineId: lifeline.id })}
              onChange={() => lifeline.met && weMet.open({ earlier: lifeline.met })}
            />
          </li>
        ))}
      </ul>
      {weMet.sheet}
    </section>
  )
}
