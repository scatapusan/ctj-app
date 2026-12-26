"use client"

import Link from "next/link"
import { useConsole } from "@/components/admin/console"
import { mayChange } from "@/components/admin/disciples/changes"
import { LessonLine, studyHref } from "@/components/admin/disciples/lesson"
import { lifelineHref, WhenPlate } from "@/components/admin/disciples/lifeline-card"
import { howManyThere } from "@/components/admin/disciples/words"
import { Chevron } from "@/components/admin/person-line"
import { EventPrint } from "@/components/brand/event-print"
import { PassageName } from "@/components/public/study/passage-name"
import { Button } from "@/components/ui/button"
import type { LifelineToday } from "@/lib/api-types"
import { lifelineInvite, whatTheyRead } from "@/lib/discipling-rules"
import { manilaClock } from "@/lib/manila"
import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"

/** The reminder for its group chat, by the phone's share sheet, or copied where there isn't one. */
async function tellTheGroup(text: string) {
  const result = await shareText(text)
  if (result === "copied") toast.success("Message copied", { description: "Paste it in the group chat." })
  if (result === "failed") toast.error("Couldn't copy it", { description: "Open the Lifeline and copy the message from there." })
}

/**
 * A Lifeline on the day it meets, the biggest thing on the page. Before it
 * starts, a reminder for the group is what's needed. After that, who was there.
 */
export function LifelineTonight({
  lifeline,
  today,
  origin,
  onWeMet,
  onChange,
}: {
  lifeline: LifelineToday
  today: string
  origin: string
  onWeMet: () => void
  /** Put tonight's meeting right. */
  onChange: () => void
}) {
  const leader = useConsole()
  const { id, name, startTime, place, study, ownStudy, met } = lifeline
  const started = !startTime || manilaClock() >= startTime.slice(0, 5)
  const read = met && whatTheyRead(met, study ? [study] : [])
  return (
    <article className="panel overflow-hidden">
      <div className="relative">
        <EventPrint seed={id} width={360} height={120} pivotAt={[0.84, 0.16]} pivot={0.9} className="h-[7.5rem] border-b-2 border-foreground" />
        <WhenPlate day={null} startTime={startTime} isToday />
      </div>
      <div className="px-4 pb-5 pt-4">
        <h3 className="title-lg break-words">
          <Link href={lifelineHref(id)} className="-my-2 flex min-h-11 items-center justify-between gap-3 py-2 hover:text-accent">
            <span className="min-w-0">{name}</span>
            <Chevron />
          </Link>
        </h3>
        {place && <p className="mt-0.5 font-semibold text-muted-foreground">{place}</p>}
        {met ? (
          <p className="mt-3 text-[17px] font-bold">
            You met. {howManyThere(met.people.length)}
            {read && (
              <>
                , and you read <PassageName passage={read} />
              </>
            )}
            .
          </p>
        ) : (
          study && (
            <Link href={studyHref(study)} className="-mx-2 mt-2.5 block rounded-xl p-2 hover:bg-secondary">
              <LessonLine study={study} label={ownStudy ? "You're reading" : "This week's lesson"} end={<Chevron />} />
            </Link>
          )
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          {met ? (
            mayChange(met, leader) && (
              <Button variant="outline" onClick={onChange} aria-haspopup="dialog">
                Change who was there
              </Button>
            )
          ) : (
            <>
              <Button size="lg" variant={started ? "default" : "outline"} className="flex-1 px-4" onClick={onWeMet} aria-haspopup="dialog">
                We met
              </Button>
              <Button
                size="lg"
                variant={started ? "outline" : "default"}
                className="flex-1 px-4"
                onClick={() =>
                  void tellTheGroup(lifelineInvite(lifeline, { day: today, today, reading: study && { passage: study.passage, link: origin + studyHref(study) } }))
                }
              >
                Tell the group
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}
