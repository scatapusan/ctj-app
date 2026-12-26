"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { addDays } from "@/lib/manila"

/** The day they talked, in a tap or two. There's nowhere to write what about. */
export function TalkedWhen({ today, title, onDay }: { today: string; title?: string; onDay: (day: string) => void }) {
  const [another, setAnother] = useState(false)
  return (
    <div className="space-y-2.5">
      {title && <h3 className="title-md">{title}</h3>}
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        <Button size="sm" className="px-2" onClick={() => onDay(today)}>
          Today
        </Button>
        <Button size="sm" variant="outline" className="px-2" onClick={() => onDay(addDays(today, -1))}>
          Yesterday
        </Button>
        <Button size="sm" variant="outline" className="px-2" aria-expanded={another} onClick={() => setAnother(!another)}>
          Another day
        </Button>
      </div>
      {another && <AnotherDay today={today} onDay={onDay} />}
      <p className="text-sm text-muted-foreground">In person, in a call or in a chat. It only keeps the day.</p>
    </div>
  )
}

function AnotherDay({ today, onDay }: { today: string; onDay: (day: string) => void }) {
  const [day, setDay] = useState("")
  const earliest = addDays(today, -60)
  const fits = day >= earliest && day <= today
  return (
    <form
      className="flex items-end gap-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        if (fits) onDay(day)
      }}
    >
      <label className="min-w-0 flex-1 text-[15px] font-bold">
        Which day?
        <Input type="date" min={earliest} max={today} value={day} onChange={(event) => setDay(event.target.value)} className="mt-1.5 tabular-nums" />
      </label>
      <Button type="submit" disabled={!fits}>
        Save
      </Button>
    </form>
  )
}

/** The same in a sheet of its own, for a talk that wasn't today. */
export function TalkedWhenSheet({ name, today, onDay, onClose }: { name: string; today: string; onDay: (day: string) => void; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title={`When did you talk with ${name}?`} size="sm">
      <TalkedWhen today={today} onDay={onDay} />
    </Sheet>
  )
}
