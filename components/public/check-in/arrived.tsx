"use client"

import Link from "next/link"
import { useState } from "react"
import { Pass } from "@/components/brand/pass"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import type { PassInfo } from "@/lib/api-types"
import { timeShort, whenShort } from "@/lib/event-texts"
import { clockTime } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const GROUPS = { youth: "Youth", ya: "YA", kids: null }

function intro(passes: PassInfo[], known: boolean): string | null {
  if (passes.length > 1) return null
  const [pass] = passes
  if (pass.already) return pass.attendedAt ? `You checked in at ${clockTime(pass.attendedAt)}.` : "You're already checked in."
  if (known) return "You're on our list already. Next time, just type your number."
  if (pass.steps === 1) return "Your first time here. Welcome to CTJ!"
  return null
}

/** You're in: the pass, and what someone might want next, in that order. */
export function Arrived({
  event,
  next,
  passes,
  known,
  announce,
  askToRemember,
  onNextPerson,
}: {
  event: PublicEvent
  next: PublicEvent | null
  passes: PassInfo[]
  /** They filled in the card, but we found them on file. */
  known: boolean
  announce: boolean
  askToRemember: boolean
  onNextPerson: () => void
}) {
  const line = intro(passes, known)
  return (
    <Step
      title={
        <span className="block text-[1.625rem]">
          {passes.length > 1 ? "You're all in!" : `You're in, ${passes[0].firstName}!`}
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

      <div className="mt-5 grid gap-2.5">
        {askToRemember && <RememberMe memberIds={passes.map((pass) => pass.memberId)} />}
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
    </Step>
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
    <div className="flex min-h-[7.25rem] flex-col justify-center rounded-xl bg-secondary px-3.5 py-2.5" aria-live="polite">
      {answer ? (
        <p className="font-bold">
          {answer === "yes" ? "Done. Next time it's just one tap." : "Okay, this phone won't remember you."}
        </p>
      ) : (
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
