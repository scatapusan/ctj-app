import { isIn, lifelinesOf, walkingWith } from "@/components/admin/disciples/changes"
import type { MeetingDraft } from "@/components/admin/disciples/meeting-draft"
import { byName } from "@/components/admin/disciples/words"
import { Tick } from "@/components/admin/door/door-row"
import { callName } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Tag } from "@/components/ui/tag"
import type { DisciplePerson, DisciplesResponse, Lifeline, Met } from "@/lib/api-types"
import { leads } from "@/lib/discipling-rules"
import { cn } from "@/lib/utils"

/** At this Lifeline without being in it, and not because it says so on file. */
const isNewHere = (memberId: string, lifeline: Lifeline, earlier: Met | null) => !isIn(lifeline, memberId) && !earlier?.people.includes(memberId)

/**
 * Who is in it, and whoever else was there. The leader holding the phone comes
 * first, then who leads, and whoever is new here last, beside the button that
 * brought them.
 */
export function whoComes(people: DisciplePerson[], { lifeline, earlier, there, me }: { lifeline: Lifeline; earlier: Met | null; there: string[]; me: string }): DisciplePerson[] {
  const roleOf = new Map(lifeline.people.map((person) => [person.memberId, person.role]))
  const place = ({ memberId }: DisciplePerson) =>
    isNewHere(memberId, lifeline, earlier) ? 3 + there.indexOf(memberId) : memberId === me ? 0 : leads(roleOf.get(memberId) ?? "member") ? 1 : 2
  return people
    .filter((person) => roleOf.has(person.memberId) || there.includes(person.memberId))
    .sort((a, b) => place(a) - place(b) || byName(a, b))
}

/** One on one it's already them. Some disciplers meet with two or three together, so the others are there to tap. */
export function withThem(data: DisciplesResponse, me: string, people: string[]): DisciplePerson[] {
  const mine = walkingWith(data, me)
  const them = data.people.filter((person) => people.includes(person.memberId))
  return them.every((person) => mine.includes(person)) ? mine.sort(byName) : them
}

/** Whoever has no Lifeline yet most likely stays in this one. Whoever has one is visiting. */
export const likelyStays = (person: DisciplePerson, data: DisciplesResponse) => lifelinesOf(data.lifelines, person.memberId).length === 0

export function WhoWasThere({
  listed,
  draft,
  lifeline,
  earlier,
  me,
  onChange,
  onSomeoneElse,
}: {
  listed: DisciplePerson[]
  draft: MeetingDraft
  /** Null for one on one. */
  lifeline: Lifeline | null
  earlier: Met | null
  me: string
  onChange: (patch: Partial<MeetingDraft>) => void
  onSomeoneElse: (from: string) => void
}) {
  const { people, join = [] } = draft
  const flip = (list: string[], memberId: string) => (list.includes(memberId) ? list.filter((id) => id !== memberId) : [...list, memberId])
  return (
    <section aria-labelledby="who-was-there">
      <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
        <h3 id="who-was-there" className="text-[0.9375rem] font-bold">
          Who was there?
        </h3>
        {lifeline && (
          <Button variant="outline" size="sm" onClick={() => onChange({ people: [...new Set([...people, ...listed.map((person) => person.memberId)])] })}>
            Everyone was there
          </Button>
        )}
      </div>
      <ul className="grid grid-cols-two gap-2">
        {listed.map((person) => {
          const { memberId } = person
          const tile = { person, here: people.includes(memberId), isMe: memberId === me, onTap: () => onChange({ people: flip(people, memberId) }) }
          return lifeline && isNewHere(memberId, lifeline, earlier) ? (
            <li key={memberId} className="col-span-full min-w-0">
              <NewHere {...tile} stays={join.includes(memberId)} onChoose={(stays) => stays !== join.includes(memberId) && onChange({ join: flip(join, memberId) })} />
            </li>
          ) : (
            <li key={memberId} className="min-w-0">
              <Tile {...tile} />
            </li>
          )
        })}
      </ul>
      {lifeline && (
        <Button id="someone-else" variant="outline" className="mt-2 w-full border-dashed" onClick={() => onSomeoneElse("someone-else")}>
          Someone else was there
        </Button>
      )}
    </section>
  )
}

interface TileProps {
  person: DisciplePerson
  here: boolean
  isMe: boolean
  onTap: () => void
}

/** Someone who may have been there. As at the door: dashed until they're tapped, then solid and green. */
function Tile({ here, ...props }: TileProps) {
  return <Face {...props} here={here} className={cn("rounded-xl border-2 border-foreground", here ? "bg-leaf" : "border-dashed bg-card")} />
}

/** Someone who isn't in this Lifeline. Nobody joins it without a word, so it says which of the two it is. */
function NewHere({ stays, onChoose, ...props }: TileProps & { stays: boolean; onChoose: (stays: boolean) => void }) {
  const { here, isMe, person } = props
  return (
    <div className={cn("rounded-xl border-2 border-foreground", here ? "bg-leaf" : "border-dashed bg-card")}>
      <Face {...props} tag={<Tag tone="new">New here</Tag>} />
      {here && (
        <div role="group" aria-label={`Will ${isMe ? "you" : callName(person)} come again?`} className="grid grid-cols-[6fr_5fr] gap-2 px-2.5 pb-2.5">
          {[true, false].map((one) => (
            <button
              key={String(one)}
              type="button"
              aria-pressed={stays === one}
              onClick={() => onChoose(one)}
              className={cn(
                "min-h-11 touch-manipulation rounded-lg border-2 border-foreground px-1 py-1 text-[0.9375rem] font-extrabold leading-tight [text-wrap:balance]",
                stays === one ? "bg-foreground text-background" : "bg-card",
              )}
            >
              {one ? "Comes from now on" : "Only this time"}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Face({ person, here, isMe, onTap, tag, className }: TileProps & { tag?: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={here}
      onClick={onTap}
      className={cn("flex min-h-16 w-full touch-manipulation items-center gap-2.5 px-2.5 py-2 text-left", className)}
    >
      <span className="relative flex shrink-0">
        <PersonAvatar name={`${callName(person)} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-10" />
        {here && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-foreground text-primary">
            <Tick className="size-5" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="line-clamp-2 break-words font-extrabold">{isMe ? "You" : callName(person)}</span>
        <span className={cn("block truncate text-sm", !here && "text-muted-foreground")}>{isMe ? callName(person) : person.lastName}</span>
      </span>
      {tag}
    </button>
  )
}
