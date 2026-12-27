"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Pass } from "@/components/brand/pass"
import { Answer } from "@/components/public/check-in/answer"
import { Forget, ForgetHere } from "@/components/public/check-in/forget"
import { TimeToRead } from "@/components/public/check-in/time-to-read"
import { Step } from "@/components/public/step"
import { EventReading } from "@/components/public/study/event-reading"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import type { FindBy, PassInfo } from "@/lib/api-types"
import { eventPath } from "@/lib/event-path"
import { timeShort, whenShort } from "@/lib/event-texts"
import { clockTime } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const GROUPS = { youth: "Youth", ya: "YA", kids: null }

const NEXT_TIME = {
  number: "so next time just type your number.",
  email: "so next time just type your email.",
  guardian: "so next time just type your parent or guardian's number.",
}

function intro(passes: PassInfo[], known: { findBy: FindBy } | undefined): string | null {
  if (passes.length > 1) return null
  const [pass] = passes
  if (pass.already) return pass.attendedAt ? `You checked in at ${clockTime(pass.attendedAt)}.` : "You're already checked in."
  if (known?.findBy) {
    return `You're on our list already, ${NEXT_TIME[known.findBy]} We kept the details we had. You can change them on My page.`
  }
  if (known) return "You're on our list already. Tell a leader the number you use now, or your parent's, so next time you can just type it."
  if (pass.firstTime) return "Your first time here. Welcome to CTJ!"
  return null
}

/** What we're reading takes its room from the pass, so on a small phone the buttons stay where they were. */
const SHORTER_PASS =
  "[@media(max-height:800px)]:[&_article>div:first-child]:h-9 [@media(max-height:800px)]:[&_article>div:nth-child(2)]:py-2.5 [@media(max-height:800px)]:[&_dl>div]:py-2 [@media(max-height:800px)]:[&_article>div:last-child]:min-h-[4.75rem]"

/** You're in: the pass, and what someone might want next, in that order. */
export function Arrived({
  event,
  next,
  passes,
  known,
  announce,
  remembered,
  ownPhone,
  onForgotten,
  onNotMe,
  onNextPerson,
}: {
  event: PublicEvent
  next: PublicEvent | null
  passes: PassInfo[]
  /** They filled in the card, but we found them on file. */
  known?: { findBy: FindBy }
  announce: boolean
  /** Those among them this phone remembers. */
  remembered: string[]
  /** This may well be their own phone, so ask if it should remember them. */
  ownPhone: boolean
  onForgotten: () => void
  /** For someone who got here by looking up a number that may be the whole family's. */
  onNotMe?: () => void
  onNextPerson: () => void
}) {
  const line = intro(passes, known)
  return (
    <Step
      title={
        <span className="block text-[1.625rem]">
          {passes.length > 1 ? "You're all checked in!" : `You're in, ${passes[0].firstName}!`}
        </span>
      }
      intro={line && <span className="block text-[15px] font-semibold">{line}</span>}
      announce={announce}
    >
      <ul className="space-y-5 pr-1.5">
        {passes.map((pass, i) => (
          <li
            key={pass.memberId}
            className={cn(
              // Kept short enough that the buttons below show on a small phone.
              "[@media(max-height:800px)]:[&_article>div:first-child]:h-16",
              event.study && SHORTER_PASS,
              // One stamp lands per check-in; the rest are already stamped.
              (i > 0 || pass.already) && "[&_.stamp-in]:animate-none [&_.thud]:animate-none",
            )}
          >
            <Pass
              eventId={event.id}
              eventName={event.name}
              day={event.day}
              firstName={`${pass.firstName} ${pass.lastInitial}`.trim()}
              state="present"
              time={pass.attendedAt || null}
              arrival={pass.arrival}
              tag={pass.group && GROUPS[pass.group]}
              note="Show this to a leader if they ask."
            />
          </li>
        ))}
      </ul>

      <TimeToRead>
        {event.doorsOpen && <NotThereYet event={event} memberIds={passes.map((pass) => pass.memberId)} />}
        {event.study && <EventReading study={event.study} when="Today we're in" className="mt-4" />}
        <div className={cn("grid gap-2.5", event.study ? "mt-3" : "mt-5")}>
          {ownPhone && remembered.length === 0 && <RememberMe memberIds={passes.map((pass) => pass.memberId)} />}
          {onNotMe && (
            <Button size="lg" variant="outline" onClick={onNotMe}>
              That&apos;s not me
            </Button>
          )}
          <Button size="lg" variant="outline" onClick={onNextPerson}>
            Check in someone else
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/me">My page</Link>
          </Button>
        </div>

        {next && (
          <p className="mt-4 border-t-2 border-dashed border-border pt-4 text-[15px]">
            Next: <strong className="break-words font-extrabold">{next.name}</strong>
            <span className="block text-muted-foreground">
              {[whenShort(next.day), timeShort(next.startTime)].filter(Boolean).join(", ")}. See you there!
            </span>
          </p>
        )}

        <div className="mt-3">
          <ForgetHere ids={remembered} onForgotten={onForgotten} />
        </div>
      </TimeToRead>
    </Step>
  )
}

/** Hours before the doors open, a tap on "I'm here already" can be a slip, at home. */
function NotThereYet({ event, memberIds }: { event: PublicEvent; memberIds: string[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function takeBack() {
    if (busy) return
    setBusy(true)
    try {
      await api("/api/attend/check-in", { method: "DELETE", body: { eventId: event.id, memberIds } })
      toast.success("Okay, you're not checked in anymore.", { description: "Check in when you get there." })
      // The same page, which asks if they're coming until the doors open.
      router.replace(eventPath(event))
      router.refresh()
    } catch (error) {
      toast.error(messageOf(error))
      setBusy(false)
    }
  }
  return (
    <Button variant="ghost" size="sm" className="mt-2 w-full" busy={busy} busyLabel="One moment" onClick={takeBack}>
      {memberIds.length > 1 ? "We're not there yet" : "I'm not there yet"}
    </Button>
  )
}

/** Asked once, after a check-in. Nothing is kept unless they say yes. */
function RememberMe({ memberIds }: { memberIds: string[] }) {
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null)
  const [busy, setBusy] = useState(false)

  async function remember() {
    if (busy) return
    setBusy(true)
    try {
      await api("/api/attend/remember", { method: "POST", body: { memberIds } })
      setAnswer("yes")
    } catch (error) {
      toast.error(messageOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[7.25rem] flex-col justify-center rounded-xl bg-secondary px-3.5 py-2.5">
      {answer === "yes" && (
        <>
          <Answer>Done. Next time it&apos;s just one tap.</Answer>
          <Forget ids={memberIds} onForgotten={() => setAnswer("no")} />
        </>
      )}
      {answer === "no" && <Answer>Okay, this phone won&apos;t remember you.</Answer>}
      {answer === null && (
        <>
          <p className="text-[15px] font-bold leading-snug">Should this phone remember you? Next time it&apos;s just one tap.</p>
          <div className="mt-2 flex gap-2.5">
            <Button size="sm" variant="ink" className="flex-1 border-foreground bg-foreground" busy={busy} onClick={remember}>
              Yes
            </Button>
            <Button size="sm" variant="outline" className="flex-1" disabled={busy} onClick={() => setAnswer("no")}>
              No thanks
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
