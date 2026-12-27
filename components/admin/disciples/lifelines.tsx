"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { soonestFirst, type Change } from "@/components/admin/disciples/changes"
import { LifelineCard, lifelineHref } from "@/components/admin/disciples/lifeline-card"
import { LifelineForm } from "@/components/admin/disciples/lifeline-form"
import { EventPrint } from "@/components/brand/event-print"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import type { DisciplesResponse } from "@/lib/api-types"

/** Every Lifeline, the next one to meet first. */
export function Lifelines({ data, change }: { data: DisciplesResponse; change: (apply: Change) => void }) {
  const router = useRouter()
  const [starting, setStarting] = useState(false)
  const { lifelines, today } = data
  const open = lifelines.filter((lifeline) => lifeline.active).sort(soonestFirst(today))
  const closed = lifelines.filter((lifeline) => !lifeline.active)

  const cards = (list: typeof lifelines) => (
    <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {list.map((lifeline) => (
        <li key={lifeline.id}>
          <LifelineCard lifeline={lifeline} data={data} />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="space-y-6">
      {open.length > 0 ? (
        <section aria-labelledby="lifelines">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 id="lifelines" className="title-lg">
              {open.length === 1 ? "1 Lifeline" : `${open.length} Lifelines`}
            </h2>
            <Button variant="outline" size="sm" onClick={() => setStarting(true)} aria-haspopup="dialog">
              Start a Lifeline
            </Button>
          </div>
          {cards(open)}
        </section>
      ) : (
        <section aria-labelledby="lifelines" className="max-w-2xl overflow-hidden rounded-2xl border-2 border-dashed border-foreground bg-card">
          <EventPrint seed="lifeline" width={360} height={84} pivotAt={[0.84, 0]} pivot={0.9} className="h-[5.25rem]" />
          <div className="px-5 pb-6 pt-5">
            <h2 id="lifelines" className="title-xl">
              No Lifelines yet
            </h2>
            <p className="mt-2 text-[1.0625rem] text-muted-foreground">
              A Lifeline is a few people who meet every week to read the Bible and pray. Say who leads it, when and where, and the app helps with the rest.
            </p>
            <Button size="lg" className="mt-5" onClick={() => setStarting(true)} aria-haspopup="dialog">
              Start a Lifeline
            </Button>
          </div>
        </section>
      )}
      {closed.length > 0 && (
        <Disclosure title="Closed" detail={closed.length} className="border-t-2 border-foreground pt-2">
          {cards(closed)}
        </Disclosure>
      )}
      {starting && (
        <LifelineForm
          data={data}
          change={change}
          onClose={() => setStarting(false)}
          onSaved={(id) => {
            setStarting(false)
            router.push(lifelineHref(id))
          }}
        />
      )}
    </div>
  )
}
