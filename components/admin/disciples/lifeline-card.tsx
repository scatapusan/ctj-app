import Link from "next/link"
import { onDay, whoLeads } from "@/components/admin/disciples/words"
import { PrintStrip } from "@/components/admin/events/event-card"
import { Tag } from "@/components/ui/tag"
import type { DisciplesResponse, Lifeline, LifelineWithMeetings } from "@/lib/api-types"
import { laterToday, meetsOn, meetsWhen, WEEKDAYS } from "@/lib/discipling-rules"
import { timeShort } from "@/lib/event-texts"

export const lifelineHref = (id: string) => `/admin/disciples/lifelines/${id}`

/** Its day and time, on a plate like an event's date. The words are beside it, so this is only to look at. */
function MeetsPlate({ day, startTime }: Pick<Lifeline, "day" | "startTime">) {
  const time = timeShort(startTime)
  if (day === null && !time) return null
  return (
    <span aria-hidden="true" className="block min-w-14 rounded-md border-2 border-foreground bg-background px-1.5 py-1.5 text-center font-extrabold leading-none">
      {day !== null && <span className="block py-1 text-[min(1.25rem,28px)] font-black tracking-[-0.02em]">{WEEKDAYS[day].slice(0, 3)}</span>}
      {time && <span className="mt-1.5 block pb-0.5 text-[min(0.75rem,15px)] tabular-nums">{time}</span>}
    </span>
  )
}

/** The same, large, on the print at the top of it. On the day itself it says so. */
export function WhenPlate({ day, startTime, isToday }: Pick<Lifeline, "day" | "startTime"> & { isToday: boolean }) {
  const time = timeShort(startTime)
  const when = isToday ? laterToday({ startTime }).split(",")[0] : day === null ? "No set day" : `${WEEKDAYS[day]}s`
  return (
    <p className="absolute bottom-3.5 left-4 rounded-lg border-2 border-foreground bg-background px-3 pb-2 pt-1.5 font-extrabold leading-none">
      <span className={time ? "block text-[0.8125rem]" : "block py-1 text-xl font-black"}>{when}</span>
      {time && <span className="mt-1 block text-[2rem] font-black tabular-nums tracking-[-0.03em]">{time}</span>}
    </p>
  )
}

/** A Lifeline in a list. The whole card opens it, and what's inside sits on top. */
export function LifelineCard({
  lifeline,
  data,
  children,
}: {
  lifeline: LifelineWithMeetings
  data: DisciplesResponse
  children?: React.ReactNode
}) {
  const { today } = data
  const [last] = lifeline.met
  const count = lifeline.people.length
  const isToday = lifeline.active && meetsOn(lifeline, today)
  return (
    <article className="panel relative flex overflow-hidden hover:bg-secondary">
      <PrintStrip seed={lifeline.id}>
        <MeetsPlate {...lifeline} />
      </PrintStrip>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-3.5 py-3">
        <p className="text-sm font-bold text-muted-foreground">
          {isToday ? <Tag tone="new">{laterToday(lifeline)}</Tag> : meetsWhen(lifeline) || "No set day"}
        </p>
        <h3 className="mt-0.5">
          <Link
            href={lifelineHref(lifeline.id)}
            className="title-md line-clamp-3 break-words outline-none after:absolute after:inset-0 after:rounded-[18px] focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-ring"
          >
            {lifeline.name}
          </Link>
        </h3>
        {lifeline.place && <p className="line-clamp-2 break-words text-[0.9375rem] text-muted-foreground">{lifeline.place}</p>}
        <p className="mt-0.5 line-clamp-2 text-[0.9375rem] font-bold">{whoLeads(lifeline, data)}</p>
        <p className="text-[0.9375rem] tabular-nums text-muted-foreground">
          {count === 1 ? "1 person" : `${count} people`}
          {last && `, last met ${onDay(last.day, today)}`}
        </p>
        {children && <div className="relative mt-3 flex flex-wrap gap-2">{children}</div>}
      </div>
    </article>
  )
}
