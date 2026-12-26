"use client"

import { useState } from "react"
import { EventPrint } from "@/components/brand/event-print"
import { SearchField } from "@/components/ui/search-field"
import { Sheet } from "@/components/ui/sheet"
import { Tag } from "@/components/ui/tag"
import type { StudyRow } from "@/lib/api-types"
import { fold } from "@/lib/search"
import { inSeries } from "@/lib/studies/series"
import { cn } from "@/lib/utils"

/** Every word typed begins a word in its title, passage or series. */
function matches({ title, passage, series }: StudyRow, typed: string): boolean {
  const words = fold(`${title} ${passage} ${series ?? ""}`).split(" ")
  return fold(typed)
    .split(" ")
    .every((word) => words.some((own) => own.startsWith(word)))
}

/** Pick this week's lesson from the ones everybody can see. */
export function ChooseLesson({
  open,
  lessons,
  chosenId,
  onChoose,
  onClose,
}: {
  open: boolean
  lessons: StudyRow[]
  chosenId: string | null
  onChoose: (lesson: StudyRow) => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState("")
  const groups = inSeries(lessons.filter((lesson) => matches(lesson, typed)))
  return (
    <Sheet open={open} onClose={onClose} title="Choose this week's lesson" description="It goes on top of the Study page, and Lifelines see it too.">
      <SearchField label="Search lessons" placeholder="Title or passage" value={typed} onValueChange={setTyped} />
      <div className="mt-4 space-y-5">
        {groups.length === 0 && <p className="text-muted-foreground">No lesson like that is on the Study page.</p>}
        {groups.map(({ series, lessons }) => (
          <section key={series}>
            <h3 className="mb-2 text-[15px] font-extrabold text-muted-foreground">{series ?? "More lessons"}</h3>
            <ul className="space-y-2">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <button
                    type="button"
                    aria-pressed={lesson.id === chosenId}
                    onClick={() => onChoose(lesson)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border-2 p-2 pr-3.5 text-left",
                      lesson.id === chosenId ? "border-foreground bg-secondary" : "border-border bg-card hover:border-foreground",
                    )}
                  >
                    <EventPrint seed={lesson.slug} width={44} height={44} tile={11} className="size-11 shrink-0 rounded-md border-2 border-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words font-extrabold leading-tight">{lesson.title}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{lesson.passage}</span>
                    </span>
                    {lesson.id === chosenId && <Tag tone="new">This week</Tag>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  )
}
