import Link from "next/link"
import { LessonLine, studyHref } from "@/components/admin/disciples/lesson"
import { onDay } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, Chevron, PersonName } from "@/components/admin/person-line"
import { PassageName } from "@/components/public/study/passage-name"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { nextForTwo, whatTheyRead } from "@/lib/discipling-rules"
import { SEMINARS } from "@/lib/insights"

/** One disciple: when you last met, what you read, and what's next. The top of the card opens their page. */
export function DiscipleCard({
  person,
  data,
  loud,
  onWeMet,
  onMessage,
}: {
  person: DisciplePerson
  data: DisciplesResponse
  /** Nothing else on the screen is more pressing than this. */
  loud: boolean
  onWeMet: () => void
  onMessage: () => void
}) {
  const { lastMet, lastOneOnOne, milestones } = person
  const name = callName(person)
  const read = lastOneOnOne && whatTheyRead(lastOneOnOne, data.studies)
  const next = nextForTwo(data.studies, person)
  const seminar = SEMINARS.find(({ key }) => !milestones[key])
  // A Lifeline since then says they're around, even when it's been a while for the two of you.
  const atLifeline = Boolean(lastMet?.lifelineId) && lastMet!.day > (lastOneOnOne?.day ?? "")

  return (
    <article className="panel overflow-hidden">
      <Link href={personHref(person.memberId, "disciples")} className="flex items-start gap-3.5 px-4 pb-3 pt-4 -outline-offset-4 hover:bg-secondary">
        <PersonAvatar name={`${name} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-14 text-lg" />
        <span className="min-w-0 flex-1">
          <h3>
            <PersonName person={person} className="line-clamp-2 break-words text-xl" />
          </h3>
          <span className="mt-1 block text-[15px] font-bold leading-snug">
            {lastOneOnOne ? (
              <>
                Met {onDay(lastOneOnOne.day, data.today)}
                {read && (
                  <>
                    , <PassageName passage={read} />
                  </>
                )}
              </>
            ) : (
              "No one-on-one yet"
            )}
          </span>
          {atLifeline && (
            <span className="block text-[15px] leading-snug text-muted-foreground">Came to Lifeline {onDay(lastMet!.day, data.today)}</span>
          )}
          {seminar && <span className="block text-[15px] leading-snug text-muted-foreground">Next seminar: {seminar.label}</span>}
        </span>
        <Chevron className="mt-5" />
      </Link>
      <div className="border-t-2 border-muted px-4 pb-4 pt-2">
        {next && (
          <Link href={studyHref(next)} className="-mx-2 mb-2 block rounded-xl p-2 hover:bg-secondary">
            <LessonLine study={next} label={lastOneOnOne ? "Next for you two" : "To begin with"} end={<Chevron />} />
          </Link>
        )}
        <div className="grid grid-cols-two gap-2.5">
          <Button size="sm" variant={loud ? "default" : "outline"} onClick={onWeMet} aria-haspopup="dialog" aria-label={`We met: ${name}`}>
            We met
          </Button>
          <Button size="sm" variant="outline" onClick={onMessage} aria-haspopup="dialog" aria-label={`Message ${name}`}>
            Message
          </Button>
        </div>
      </div>
    </article>
  )
}
