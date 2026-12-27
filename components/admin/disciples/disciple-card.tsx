import Link from "next/link"
import { LastTimes } from "@/components/admin/disciples/last-times"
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

/** Three beside each other, also on the smallest phone. */
const small = "px-1 text-[0.875rem] min-[22.5em]:px-2 min-[25em]:text-[0.9375rem]"

/** One disciple: when you last talked, met and read, and what's next. The top of the card opens their page. */
export function DiscipleCard({
  person,
  data,
  me,
  first,
  onTalked,
  onWeMet,
  onMessage,
}: {
  person: DisciplePerson
  data: DisciplesResponse
  me: string
  /** It's been a while, and nobody has waited longer. */
  first: boolean
  onTalked: () => void
  onWeMet: () => void
  onMessage: () => void
}) {
  const { lastOneOnOne, milestones } = person
  const name = callName(person)
  const read = lastOneOnOne && whatTheyRead(lastOneOnOne, data.studies)
  const next = nextForTwo(data.studies, person)
  const seminar = SEMINARS.find(({ key }) => !milestones[key])

  return (
    <article className="panel overflow-hidden">
      <Link href={personHref(person.memberId, "disciples")} className="flex items-start gap-3.5 px-4 pb-3 pt-4 -outline-offset-4 hover:bg-secondary">
        <PersonAvatar name={`${name} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-14 text-[18px]" />
        <span className="min-w-0 flex-1">
          <h3>
            {/* Also with very big letters, a last name like "Panganiban" stays in one piece. */}
            <PersonName person={person} className="line-clamp-3 break-words text-[min(1.25rem,9vw)]" />
          </h3>
          <span className="mt-1 block text-[0.9375rem] font-bold leading-snug">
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
          {seminar && <span className="block text-[0.9375rem] leading-snug text-muted-foreground">Next seminar: {seminar.label}</span>}
        </span>
        <Chevron className="mt-5" />
      </Link>
      <LastTimes person={person} data={data} me={me} className="border-y-2 border-muted px-4 py-2.5" />
      <div className="px-4 pb-4 pt-2">
        {next && (
          <Link href={studyHref(next)} className="-mx-2 mb-2 block rounded-xl p-2 hover:bg-secondary">
            <LessonLine study={next} label={lastOneOnOne ? "Next for you two" : "To begin with"} end={<Chevron />} />
          </Link>
        )}
        <div className="flex flex-wrap gap-1.5 min-[22.5em]:gap-2 [&>*]:flex-1">
          <Button size="sm" variant="outline" className={small} onClick={onTalked} aria-label={`We talked: ${name}`}>
            We talked
          </Button>
          <Button size="sm" variant="outline" className={small} onClick={onWeMet} aria-haspopup="dialog" aria-label={`We met: ${name}`}>
            We met
          </Button>
          <Button size="sm" variant={first ? "default" : "outline"} className={small} onClick={onMessage} aria-haspopup="dialog" aria-label={`Message ${name}`}>
            Message
          </Button>
        </div>
      </div>
    </article>
  )
}
