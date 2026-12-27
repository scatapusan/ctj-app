import { personIn } from "@/components/admin/disciples/changes"
import { onDay } from "@/components/admin/disciples/words"
import { callName } from "@/components/admin/person-line"
import type { DisciplePerson, DisciplesResponse, Talked } from "@/lib/api-types"
import { CAME, STUDIED, TALKED, weekBegins, WEEKS } from "@/lib/keeping-up"
import { shortDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

/** 'with Andi', 'Andi called', 'you messaged'. Without a name once that leader is no longer on file. */
export function howTheyTalked(how: Talked["how"], by: string | null): string | null {
  if (how === "called" || how === "messaged") return by ? `${by} ${how}` : how === "called" ? "a call" : "a message"
  return [how === "met" && "one on one", by && `with ${by}`].filter(Boolean).join(" ") || null
}

/** 'Dec 12, Andi called'. */
export function talkedInWords(talked: Talked, data: Pick<DisciplesResponse, "people" | "today">, me: string): string {
  const by = personIn(data, talked.by)
  return [onDay(talked.day, data.today), howTheyTalked(talked.how, talked.by === me ? "you" : by && callName(by))].filter(Boolean).join(", ")
}

const LINES = [
  { what: TALKED, title: "Talked", never: "no record in six months", fill: "bg-coral" },
  { what: STUDIED, title: "Bible study", never: "no record yet", fill: "bg-foreground" },
  { what: CAME, title: "Came", never: "no record yet", fill: "bg-primary text-primary-foreground" },
] as const

/**
 * When somebody last talked with them, when they were last at a Bible study, and
 * when they last came, with the last twelve weeks beside each: a stitch for a
 * week in which it happened, and nothing for one in which it didn't.
 */
export function LastTimes({
  person,
  data,
  me,
  className,
}: {
  person: DisciplePerson
  data: Pick<DisciplesResponse, "people" | "today">
  me: string
  className?: string
}) {
  const { today } = data
  const last = {
    [TALKED]: person.talked && talkedInWords(person.talked, data, me),
    [STUDIED]: person.study && `${onDay(person.study.day, today)}, ${person.study.at}`,
    [CAME]: person.lastSeen && `${onDay(person.lastSeen.day, today)}, ${person.lastSeen.name}`,
  }
  return (
    <dl className={cn("space-y-1.5", className)}>
      {LINES.map(({ what, title, never, fill }) => (
        <div key={what} className="flex items-center gap-3">
          <div className="line-clamp-2 min-w-0 flex-1 break-words text-[0.9375rem] leading-snug">
            <dt className="inline font-semibold text-muted-foreground">{title}:</dt>{" "}
            <dd className={cn("inline", last[what] ? "font-extrabold" : "font-semibold text-muted-foreground")}>{last[what] ?? never}</dd>
          </div>
          <dd className="shrink-0">
            <Stitches weeks={person.weeks} what={what} fill={fill} today={today} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Twelve weeks in a row, this one at the end. */
function Stitches({ weeks, what, fill, today }: { weeks: number[]; what: number; fill: string; today: string }) {
  const days = weeks.flatMap((week, i) => (week & what ? [shortDay(weekBegins(i, today), today)] : []))
  return (
    <span className="relative flex h-6 items-center gap-0.5">
      <span className="sr-only">{days.length > 0 ? `In the weeks from ${days.join(", ")}` : `Not in the last ${WEEKS} weeks`}</span>
      {weeks.map((week, i) => (
        <span key={i} aria-hidden="true" className="grid h-6 w-[7px] place-items-center">
          <span className={week & what ? cn("h-[18px] w-[7px] rounded-full border-[1.5px] border-foreground", fill) : "size-1 rounded-full bg-border"} />
        </span>
      ))}
    </span>
  )
}
