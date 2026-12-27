"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { addDays, dayNow } from "@/lib/manila"

/** "Not saved. No signal." may have been saved after all. Another day that's tapped this soon after it is meant in place of it. */
export const SAME_GO_MS = 10 * 60_000

interface Props {
  today: string
  /** That day came from the server a moment ago. If not, the page may have been open since before midnight. */
  justAsked?: boolean
  title?: string
  /** The day that's being saved. Until then nothing else can be tapped. */
  saving?: string | null
  /** Without a day it was today, also when this has been open since before midnight. */
  onDay: (day?: string) => void
}

/** The day they talked, in a tap or two. There's nowhere to write what about. */
export function TalkedWhen({ today: given, justAsked = false, title, saving = null, onDay }: Props) {
  const [today] = useState(() => (justAsked ? given : dayNow(given)))
  const yesterday = addDays(today, -1)
  const [another, setAnother] = useState(false)
  const quick = (day: string) => ({ size: "sm" as const, className: "px-2", busy: saving === day, busyLabel: "Saving", disabled: saving !== null && saving !== day, onClick: () => onDay(day) })
  return (
    <div className="space-y-2.5">
      {title && <h3 className="title-md">{title}</h3>}
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        <Button {...quick(today)} variant={another ? "outline" : "default"} onClick={() => onDay()}>
          Today
        </Button>
        <Button {...quick(yesterday)} variant="outline">
          Yesterday
        </Button>
        <Button size="sm" variant="outline" className="px-2" aria-expanded={another} disabled={saving !== null} onClick={() => setAnother(!another)}>
          Another day
        </Button>
      </div>
      {another && <AnotherDay today={today} saving={saving !== null && saving !== today && saving !== yesterday} onDay={onDay} />}
      <p className="text-sm text-muted-foreground">In person, in a call or in a chat. It only keeps the day.</p>
    </div>
  )
}

function AnotherDay({ today, saving, onDay }: { today: string; saving: boolean; onDay: (day: string) => void }) {
  const id = useId()
  const [day, setDay] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const earliest = addDays(today, -60)
  return (
    <form
      noValidate
      className="flex flex-wrap items-end gap-2.5"
      onSubmit={(event) => {
        event.preventDefault()
        if (saving) return
        // An iPhone offers every day there is, whatever `min` and `max` say.
        const wrong = !day ? "Pick a day first." : day > today ? "That day hasn't come yet." : day < earliest ? "Pick a day in the last two months." : null
        setProblem(wrong)
        if (!wrong) onDay(day)
      }}
    >
      {/* With very big letters the date needs the whole width. */}
      <label className="min-w-0 flex-[1_1_11rem] text-[0.9375rem] font-bold">
        Which day?
        <Input
          type="date"
          min={earliest}
          max={today}
          value={day}
          onChange={(event) => {
            setDay(event.target.value)
            setProblem(null)
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          className="mt-1.5 tabular-nums"
        />
      </label>
      <Button type="submit" busy={saving} busyLabel="Saving">
        Save
      </Button>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="basis-full text-[0.9375rem] font-bold text-destructive">
          {problem}
        </p>
      )}
    </form>
  )
}

/** The same in a sheet of its own, for a talk that wasn't today. */
export function TalkedWhenSheet({
  name,
  onClose,
  children,
  ...when
}: Omit<Props, "title"> & {
  name: string
  onClose: () => void
  children?: React.ReactNode
}) {
  return (
    <Sheet open onClose={onClose} title={`When did you talk with ${name}?`} size="sm">
      <TalkedWhen {...when} />
      {children}
    </Sheet>
  )
}
