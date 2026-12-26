import { callName } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import type { DisciplePerson } from "@/lib/api-types"
import { A_WHILE, laceOf } from "@/lib/keeping-up"
import { daysBetween } from "@/lib/manila"
import { cn } from "@/lib/utils"

/** How long ago, as short as it gets: 'Today', '3 days', '2 weeks', '4 months'. */
export function agoShort(day: string | null, today: string): string {
  if (!day) return "No record"
  const days = daysBetween(day, today)
  if (days <= 0) return "Today"
  if (days <= A_WHILE) return days === 1 ? "Yesterday" : `${days} days`
  return days < 60 ? `${Math.floor(days / 7)} weeks` : `${Math.floor(days / 30)} months`
}

/**
 * Somebody's face with their name under it, and for whoever is around it, when
 * they were last talked with. Its letters are in pixels: a web has room for just
 * this much, and a tap brings the same in letters as big as anyone needs them.
 */
export function Face({
  person,
  name,
  today,
  hub = false,
  chosen = false,
  has = 0,
  small = false,
  bare = false,
}: {
  person: DisciplePerson
  /** What they're called here. */
  name: string
  today: string
  /** In the middle, or somewhere to put people. */
  hub?: boolean
  /** One of those they're looking for. */
  chosen?: boolean
  /** How many they disciple themselves. */
  has?: number
  /** For many at once. */
  small?: boolean
  /** Without when they were last talked with: it's about who they are, not how they are. */
  bare?: boolean
}) {
  const days = !hub && !bare
  return (
    <span className="relative flex w-full flex-col items-center text-center">
      <span className={cn("relative rounded-full", chosen && "ring-[5px] ring-primary")}>
        <PersonAvatar
          name={`${callName(person)} ${person.lastName}`}
          photoUrl={person.photoUrl}
          seed={person.memberId}
          className={cn(
            hub ? "size-[68px] text-[20px]" : small ? "size-[44px] text-[14px]" : "size-[52px] text-[16px]",
            days && laceOf(person.talked, today) === "dashed" && "border-dashed",
          )}
        />
        {has > 0 && (
          <span className="absolute -right-2 -top-1 min-w-[24px] rounded-full border-2 border-foreground bg-primary px-1 text-center text-[12px] font-extrabold leading-[20px] tabular-nums">
            <span className="sr-only">disciples </span>
            {has}
          </span>
        )}
      </span>
      {/* On its own ground, so that a lace behind it doesn't cross the words. */}
      <span className="flex max-w-full flex-col rounded-md bg-[--ground] px-1 pt-[4px]">
        <span className={cn("line-clamp-1 break-all font-extrabold leading-tight", hub ? "text-[16px]" : "text-[14px]")}>{name}</span>
        {days && (
          <span className="text-[12px] font-semibold leading-tight text-muted-foreground">
            <span className="sr-only">last talked with: </span>
            {agoShort(person.talked?.day ?? null, today)}
          </span>
        )}
      </span>
    </span>
  )
}
