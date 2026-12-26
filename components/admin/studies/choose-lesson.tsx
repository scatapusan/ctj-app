"use client"

import { PickLesson } from "@/components/admin/disciples/lesson"
import { Sheet } from "@/components/ui/sheet"
import type { StudyRow } from "@/lib/api-types"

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
  return (
    <Sheet open={open} onClose={onClose} title="Choose this week's lesson" description="It goes on top of the Study page, and Lifelines see it too.">
      <PickLesson studies={lessons} current={chosenId} note={({ id }) => (id === chosenId ? "It's this week's now" : null)} onPick={onChoose} />
    </Sheet>
  )
}
