import { LeaderNotes } from "@/components/public/study/lesson-parts"
import { SomethingSerious } from "@/components/public/study/something-serious"

/** What whoever leads the lesson gets to read. On the lesson's own page it's folded, so here it's in the open. */
export function ForLeading({ notes }: { notes: string | null }) {
  return (
    <section aria-labelledby="notes" className="space-y-4">
      <h2 id="notes" className="title-lg">
        For whoever is leading
      </h2>
      {notes && <LeaderNotes notes={notes} />}
      <SomethingSerious />
    </section>
  )
}
