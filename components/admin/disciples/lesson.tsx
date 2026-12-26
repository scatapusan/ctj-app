import { Refs } from "@/components/admin/disciples/met-row"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import type { StudyBrief } from "@/lib/api-types"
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
        <span className="line-clamp-2 break-words font-extrabold leading-tight">{study.title}</span>
        <span className="block text-sm leading-snug text-muted-foreground">
          <Refs>{study.passage}</Refs>
        </span>
        {note && <span className="block text-sm font-bold leading-snug">{note}</span>}
      </span>
      {end}
    </span>
  )
}

/** Series together, in the library's order. */
function bySeries(studies: StudyBrief[]): [string | null, StudyBrief[]][] {
  const groups = new Map<string | null, StudyBrief[]>()
  for (const study of studies) groups.set(study.series, [...(groups.get(study.series) ?? []), study])
  return [...groups]
}

/** The church's own library, to choose from. */
export function PickLesson({
  studies,
  current,
  note,
  onPick,
}: {
  studies: StudyBrief[]
  current: string | null
  /** When they read this one before: 'You read this on Dec 12'. */
  note: (study: StudyBrief) => string | null
  onPick: (study: StudyBrief) => void
}) {
  return (
    <div className="space-y-5">
      {bySeries(studies).map(([series, lessons]) => (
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
    <div className="flex items-center gap-3 rounded-xl border-2 border-foreground bg-card p-2.5">
      <div className="min-w-0 flex-1">{children}</div>
      <Button id={id} variant="outline" size="sm" className="shrink-0" onClick={onChange}>
        Change
      </Button>
    </div>
  )
}
