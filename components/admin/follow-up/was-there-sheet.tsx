import { callName } from "@/components/admin/person-line"
import { Sheet } from "@/components/ui/sheet"
import type { CarePerson, FollowUpsResponse } from "@/lib/api-types"
import { shortDay } from "@/lib/manila"

export type RecentEvent = FollowUpsResponse["recentEvents"][number]

/** Which fellowship were they at? Puts them on that event's list. */
export function WasThereSheet({
  person,
  events,
  today,
  onChoose,
  onClose,
}: {
  /** Null keeps it closed. */
  person: CarePerson | null
  events: RecentEvent[]
  today: string
  onChoose: (event: RecentEvent) => void
  onClose: () => void
}) {
  // They're already on the list for the last one we have them at.
  const since = events.filter((event) => event.day > (person?.last?.day ?? ""))
  return (
    <Sheet
      open={person !== null}
      onClose={onClose}
      title={`Where was ${person ? callName(person) : ""}?`}
      description="This adds them to that event's list. If it was more than one, pick the latest."
      size="sm"
    >
      <ul className="space-y-2">
        {since.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onChoose(event)}
              className="block min-h-16 w-full rounded-xl border-2 border-foreground bg-card px-3.5 py-2.5 text-left hover:bg-secondary"
            >
              <span className="block font-extrabold leading-tight">{event.name}</span>
              <span className="mt-0.5 block text-sm tabular-nums text-muted-foreground">
                {shortDay(event.day, today)}, {event.attended} on the list
                {event.headcount === null ? ", room not counted" : `, ${event.headcount} in the room`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
