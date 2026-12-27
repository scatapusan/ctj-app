import { EventPrint } from "@/components/brand/event-print"
import { timeShort } from "@/lib/event-texts"
import { clockTime, fullDay, weekday } from "@/lib/manila"
import { cn } from "@/lib/utils"

interface PassProps {
  eventId: string
  eventName: string
  day: string
  firstName: string
  lastName?: string | null
  /**
   * present    — solid outline and the stamp.
   * registered — dashed outline, no stamp: signed up, not here yet.
   */
  state: "present" | "registered"
  /** When they came in. */
  time?: string | null
  /** The how-many-eth person to arrive. */
  arrival?: number | null
  /** Shown in the third box when there is no arrival number. */
  tag?: string | null
  /** When it starts, for a pass made before the day. Takes the third box. */
  starts?: string | null
  note?: React.ReactNode
}

/** Long names step down in size so they stay on one line for as long as they can. */
function nameSize(name: string): string {
  if (name.length <= 8) return "text-[3.75rem]"
  if (name.length <= 11) return "text-[3rem]"
  if (name.length <= 14) return "text-[2.5rem]"
  return "text-[2rem]"
}

/** Side by side for as long as their words fit. With big letters they go below each other, and nothing runs over the next one. */
function Box({ label, value, detail, className }: { label: string; value: string; detail?: string; className: string }) {
  return (
    <div className={cn("-ml-0.5 -mt-0.5 min-w-min border-l-2 border-t-2 border-edge px-3 pb-3 pt-2.5", className)}>
      <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
      <dd>
        <span className="block text-xl font-black tabular-nums leading-tight tracking-[-0.02em]">{value}</span>
        {detail && <span className="block text-xs font-bold tabular-nums">{detail}</span>}
      </dd>
    </div>
  )
}

/**
 * What you get for showing up. Built like the label on a shoebox, and useful
 * like one: a leader can check the event, the name and the time at a glance.
 */
export function Pass({ eventId, eventName, day, firstName, lastName, state, time, arrival, tag, starts, note }: PassProps) {
  const present = state === "present"
  return (
    <article
      className={cn(
        "overflow-hidden rounded-2xl border-2 bg-card",
        present ? "thud border-edge shadow-pop-lg" : "border-dashed border-foreground",
      )}
    >
      <EventPrint
        seed={eventId}
        width={360}
        height={96}
        pivot={1.05}
        className={cn("h-24 border-b-2 border-edge", !present && "border-dashed")}
      />
      <div className="px-4 pb-4 pt-3.5">
        <p className="text-[0.9375rem] font-bold leading-snug text-muted-foreground">{eventName}</p>
        <h2 className={cn("mt-1.5 break-words font-black leading-[0.95] tracking-[-0.04em]", nameSize(firstName))}>
          {firstName}
        </h2>
        {lastName && <p className="mt-1.5 text-xl font-bold leading-tight">{lastName}</p>}
      </div>
      <dl
        className={cn(
          "flex flex-wrap overflow-hidden border-t-2 border-edge",
          !present && "border-dashed [&>div]:border-dashed",
        )}
      >
        <Box label="Day" value={weekday(day, "short")} detail={fullDay(day)} className="flex-[10_1_30%]" />
        {present ? (
          <Box label="Time in" value={time ? clockTime(time) : "Now"} className="flex-[11_1_33%]" />
        ) : (
          <Box label="Status" value="Coming" detail="See you there!" className="flex-[11_1_33%]" />
        )}
        {arrival ? (
          <Box label="Arrival" value={`#${arrival}`} detail={tag ?? undefined} className="flex-[9_1_27%]" />
        ) : starts ? (
          <Box label="Time" value={timeShort(starts)} className="flex-[9_1_27%]" />
        ) : (
          <Box label="Group" value={tag || "CTJ"} className="flex-[9_1_27%]" />
        )}
      </dl>
      <div className="flex min-h-[6.5rem] flex-wrap items-center gap-3 border-t-2 border-dashed border-edge bg-secondary px-4 py-4">
        <div className="min-w-0 flex-[1_1_4.5rem] text-sm font-bold leading-snug">
          {note ?? (present ? "Show this to a leader if they ask." : "A leader will stamp this when you arrive.")}
        </div>
        {present && (
          <span
            role="img"
            className="stamp-in -mr-1 ml-auto shrink-0 rotate-[-8deg] rounded-lg border-4 border-leaf-deep px-3 pb-2 pt-1.5 text-[min(1.75rem,11vw)] font-black leading-none tracking-[0.02em] text-leaf-deep ya:mr-0 ya:rotate-0 ya:border-0 ya:bg-leaf ya:py-2.5 ya:text-[min(1.0625rem,7vw)] ya:tracking-[0.07em]"
            aria-label="Present"
          >
            PRESENT
          </span>
        )}
      </div>
    </article>
  )
}
