import { useState } from "react"
import { Chevron } from "@/components/admin/person-line"
import { EventPrint } from "@/components/brand/event-print"
import { PassageName } from "@/components/public/study/passage-name"
import { Button } from "@/components/ui/button"
import { SearchField } from "@/components/ui/search-field"
import type { StudyBrief } from "@/lib/api-types"
import { fold } from "@/lib/search"
import { inSeries } from "@/lib/studies/series"
import { cn } from "@/lib/utils"

/** The page people read together, and the one for whoever is leading. */
export const studyHref = ({ slug }: Pick<StudyBrief, "slug">) => `/study/${slug}`
export const leadHref = (study: Pick<StudyBrief, "slug">) => `${studyHref(study)}/lead`

/** A lesson in a line: its own print, what it's called, what we read. */
export function LessonLine({
  study,
  label,
  note,
  end,
}: {
  study: Pick<StudyBrief, "slug" | "title" | "passage">
  /** What it is here, such as 'Next lesson'. */
  label?: string
  /** Something worth knowing, under the passage. */
  note?: React.ReactNode
  end?: React.ReactNode
}) {
  return (
    <span className="flex min-w-0 items-center gap-3 text-left">
      <span aria-hidden="true" className="size-12 shrink-0 self-start overflow-hidden rounded-lg border-2 border-foreground">
        <EventPrint seed={study.slug} width={48} height={48} tile={12} pivot={0.62} className="h-full" />
      </span>
      <span className="min-w-0 flex-1">
        {label && <span className="block text-sm font-bold text-muted-foreground">{label}</span>}
        <span className="line-clamp-3 break-words font-extrabold leading-tight">{study.title}</span>
        <span className="block text-sm leading-snug text-muted-foreground">
          <PassageName passage={study.passage} />
        </span>
        {note && <span className="block text-sm font-bold leading-snug">{note}</span>}
      </span>
      {end}
    </span>
  )
}

/** Every word typed begins a word in its title, passage or series. */
function matches({ title, passage, series }: StudyBrief, typed: string): boolean {
  const words = fold(`${title} ${passage} ${series ?? ""}`).split(" ")
  return fold(typed)
    .split(" ")
    .every((word) => words.some((own) => own.startsWith(word)))
}

/** The church's own library, to choose from. Series together, in the library's order. */
export function PickLesson<T extends StudyBrief>({
  studies,
  current,
  note,
  onPick,
}: {
  studies: T[]
  current: string | null
  /** Something worth knowing before picking it: 'You read this on Dec 12'. */
  note: (study: T) => string | null
  onPick: (study: T) => void
}) {
  const [typed, setTyped] = useState("")
  const found = inSeries(studies.filter((study) => matches(study, typed)))
  return (
    <div className="space-y-5">
      <SearchField label="Search lessons" placeholder="Title or passage" value={typed} onValueChange={setTyped} />
      {found.length === 0 && <p className="text-muted-foreground">No lesson like that is on the Study page.</p>}
      {found.map(({ series, lessons }) => (
        <section key={series ?? ""}>
          <h3 className="title-md mb-1.5">{series ?? "More lessons"}</h3>
          <ul className="space-y-2">
            {lessons.map((study) => (
              <li key={study.id}>
                <button
                  type="button"
                  aria-pressed={study.id === current}
                  onClick={() => onPick(study)}
                  className={cn(
                    "block w-full rounded-xl border-2 p-2.5",
                    study.id === current ? "border-foreground bg-secondary" : "border-border bg-card hover:border-foreground",
                  )}
                >
                  <LessonLine study={study} note={note(study)} end={<Chevron />} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** What was chosen, with a way to choose something else. */
export function Chosen({ children, onChange, id }: { children: React.ReactNode; onChange: () => void; id?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-foreground bg-card p-2.5">
      <div className="min-w-0 flex-1 basis-[9rem]">{children}</div>
      <Button id={id} variant="outline" size="sm" className="shrink-0" onClick={onChange}>
        Change
      </Button>
    </div>
  )
}
