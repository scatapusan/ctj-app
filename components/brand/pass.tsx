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

function Box({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 px-3 pb-3 pt-2.5">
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
        present ? "thud border-foreground shadow-pop-lg" : "border-dashed border-foreground",
      )}
    >
      <EventPrint
        seed={eventId}
        width={360}
        height={96}
        pivot={1.05}
        className={cn("h-24 border-b-2 border-foreground", !present && "border-dashed")}
      />
      <div className="px-4 pb-4 pt-3.5">
        <p className="text-[15px] font-bold leading-snug text-muted-foreground">{eventName}</p>
        <h2 className={cn("mt-1.5 break-words font-black leading-[0.95] tracking-[-0.04em]", nameSize(firstName))}>
          {firstName}
        </h2>
        {lastName && <p className="mt-1.5 text-xl font-bold leading-tight">{lastName}</p>}
      </div>
      <dl
        className={cn(
          "grid grid-cols-[1fr_1.1fr_0.9fr] divide-x-2 divide-foreground border-t-2 border-foreground",
          !present && "divide-dashed border-dashed",
        )}
      >
        <Box label="Day" value={weekday(day, "short")} detail={fullDay(day)} />
        {present ? (
          <Box label="Time in" value={time ? clockTime(time) : "Now"} />
        ) : (
          <Box label="Status" value="Coming" detail="See you there!" />
        )}
        {arrival ? (
          <Box label="Arrival" value={`#${arrival}`} detail={tag ?? undefined} />
        ) : starts ? (
          <Box label="Time" value={timeShort(starts)} />
        ) : (
          <Box label="Group" value={tag || "CTJ"} />
        )}
      </dl>
      <div className="relative flex min-h-[6.5rem] items-center border-t-2 border-dashed border-foreground bg-secondary px-4 py-4">
        <div className={cn("text-sm font-bold leading-snug", present && "max-w-[7.25rem] max-[350px]:max-w-[5.25rem]")}>
          {note ?? (present ? "Show this to a leader if they ask." : "A leader will stamp this when you arrive.")}
        </div>
        {present && (
          <span
            role="img"
            className="stamp-in absolute right-3 top-1/2 -mt-7 rotate-[-8deg] rounded-lg border-4 border-leaf-deep px-3 pb-2 pt-1.5 text-[1.75rem] font-black leading-none tracking-[0.02em] text-leaf-deep"
            aria-label="Present"
          >
            PRESENT
          </span>
        )}
      </div>
    </article>
  )
}
