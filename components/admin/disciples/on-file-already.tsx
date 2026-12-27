import { personIn } from "@/components/admin/disciples/changes"
import { MetRow } from "@/components/admin/disciples/met-row"
import { onDay, theNames, whoRecorded } from "@/components/admin/disciples/words"
import type { DisciplesResponse, Met } from "@/lib/api-types"
import { whatTheyRead } from "@/lib/discipling-rules"
import { shortDay, weekday } from "@/lib/manila"

/** The day they've picked is on file already. What it says, before anyone types it in a second time. */
export function OnFileAlready({ met, data, me }: { met: Met; data: DisciplesResponse; me: string }) {
  const { today, studies } = data
  return (
    <section>
      <p className="mb-2.5 text-[1.0625rem] font-bold">
        {whoRecorded(met, data, me) ?? "Someone"} recorded {onDay(met.day, today)} already.
      </p>
      <div className="rounded-xl border-2 border-foreground bg-card px-3.5 py-3">
        <MetRow
          day={`${weekday(met.day, "short")}, ${shortDay(met.day, today)}`}
          study={studies.find(({ id }) => id === met.studyId)}
          passage={whatTheyRead(met, studies)}
          under={theNames(met.people.flatMap((id) => personIn(data, id) ?? []))}
        />
      </div>
    </section>
  )
}
