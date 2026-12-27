import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { monthName, shortDay } from "@/lib/manila"
import { lastTwelveMonths } from "@/lib/months"
import { cn } from "@/lib/utils"

function byMonth<T extends { day: string }>(points: T[], today?: string) {
  return lastTwelveMonths(today).map((month) => ({ month, points: points.filter((point) => point.day.startsWith(month)) }))
}

export interface TurnoutPoint {
  eventId: string
  name: string
  day: string
  attended: number
  headcount: number | null
}

/**
 * How each event went, for leaders. Its print is as tall as the list; a dashed
 * outline above it is people who were counted in the room but not on the list.
 *
 * Six events a year don't need a chart with axes. The number is on every bar.
 *
 * Every bar opens its event, so none is narrower than a thumb can choose: a month
 * with two takes room from the empty ones, and half a year that is too full for
 * a small phone goes on to the next line.
 */
export function TurnoutStrip({ points, today, className }: { points: TurnoutPoint[]; today?: string; className?: string }) {
  const months = byMonth(points, today)
  const peak = Math.max(1, ...points.map((point) => Math.max(point.attended, point.headcount ?? 0)))
  const TALL = 104
  const height = (people: number) => Math.max(people > 0 ? 14 : 0, Math.round((people / peak) * TALL))
  const anyGap = points.some((point) => (point.headcount ?? 0) > point.attended)

  return (
    <div className={className}>
      {/* The two halves are side by side where both fit, and one above the other where they don't. */}
      <div className="flex flex-wrap gap-x-2 gap-y-5">
        {[months.slice(0, 6), months.slice(6)].map((half) => (
          <ol key={half[0].month} className="flex min-w-0 flex-auto flex-wrap gap-x-2 gap-y-5">
            {half.map(({ month, points: events }) => (
              <li key={month} className="flex flex-auto flex-col justify-end">
                <div className="flex items-end justify-center gap-1" style={{ minHeight: TALL + 24 }}>
                  {events.map((event) => {
                    const missing = Math.max(0, (event.headcount ?? 0) - event.attended)
                    const label = `${event.name}, ${shortDay(event.day, today)}: ${event.attended} on the list${
                      missing ? `, ${event.headcount} in the room` : ""
                    }`
                    return (
                      <Link
                        key={event.eventId}
                        href={`/admin/events/${event.eventId}`}
                        aria-label={label}
                        title={label}
                        className="group flex min-w-6 max-w-11 flex-1 flex-col items-center rounded-lg"
                      >
                        <span className="mb-1 text-[0.9375rem] font-black tabular-nums leading-none">{event.attended}</span>
                        {missing > 0 && (
                          <span
                            aria-hidden="true"
                            className="w-full rounded-t-lg border-2 border-b-0 border-dashed border-foreground"
                            style={{ height: height(event.headcount!) - height(event.attended) }}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative block w-full overflow-hidden border-2 border-foreground group-hover:border-accent",
                            missing > 0 ? "rounded-b-lg" : "rounded-lg",
                          )}
                          style={{ height: height(event.attended) }}
                        >
                          {/* Absolute, so the picture has no say in how wide the bar is. */}
                          <EventPrint seed={event.eventId} width={44} height={TALL} tile={11} pivot={0.5} className="absolute inset-0" />
                        </span>
                      </Link>
                    )
                  })}
                  {events.length === 0 && <span aria-hidden="true" className="h-1.5 w-full max-w-11 rounded-full bg-disabled" />}
                </div>
                <span
                  className={cn(
                    "mt-1.5 text-center text-xs font-extrabold",
                    events.length === 0 && "text-muted-foreground",
                  )}
                >
                  {monthName(`${month}-01`, "short")}
                  {events.length === 0 && <span className="sr-only">: no event</span>}
                </span>
              </li>
            ))}
          </ol>
        ))}
      </div>
      {anyGap && (
        <p className="mt-4 text-sm text-muted-foreground">Dashed: people counted in the room who weren&apos;t on the list.</p>
      )}
    </div>
  )
}

export interface WalkPoint {
  eventId: string
  name: string
  day: string
  /** Leave out for a member's own page: it only ever shows events they came to. */
  came?: boolean
}

/**
 * One person's year: the prints they've collected.
 *
 * A month with nothing looks the same whether they missed it or nothing was on.
 * On a leader's screen an event they aren't on the list for is a dashed box:
 * a question, not a mark against them.
 */
export function WalkStrip({ points, today, className }: { points: WalkPoint[]; today?: string; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-4 gap-x-2.5 gap-y-3 sm:grid-cols-6", className)}>
      {byMonth(points, today).map(({ month, points: events }) => {
        const came = events.some((event) => event.came !== false)
        const spoken = events
          .map((event) => `${event.name}, ${shortDay(event.day, today)}${event.came === false ? ", not on the list" : ""}`)
          .join("; ")
        return (
          <li key={month} className="min-w-0 text-center">
            <div className="flex h-14 gap-1" title={spoken || undefined}>
              {events.length === 0 && <span aria-hidden="true" className="flex-1 rounded-lg bg-disabled" />}
              {events.map((event) =>
                event.came === false ? (
                  <span key={event.eventId} aria-hidden="true" className="min-w-0 flex-1 rounded-lg border-2 border-dashed border-border" />
                ) : (
                  <span key={event.eventId} aria-hidden="true" className="min-w-0 flex-1 overflow-hidden rounded-lg border-2 border-foreground">
                    <EventPrint seed={event.eventId} width={76} height={56} tile={13} pivot={0.62} className="h-full" />
                  </span>
                ),
              )}
            </div>
            <span className={cn("mt-1 block text-xs font-extrabold", !came && "text-muted-foreground")}>
              {monthName(`${month}-01`, "short")}
              {spoken && <span className="sr-only">: {spoken}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
