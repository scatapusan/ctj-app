import { useEffect, useRef } from "react"
import Link from "next/link"
import { whoHasIt, whyThem } from "@/components/admin/follow-up/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, PersonLine } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import type { CarePerson, FollowUpAction } from "@/lib/api-types"
import { isReached, isSettled } from "@/lib/follow-ups"
import { cn } from "@/lib/utils"

/**
 * One person to reach out to. Dashed until someone has, then solid.
 *
 * Someone taken off the list keeps their place for the rest of the day: a wrong
 * tap needs somewhere to be put right, and nothing below jumps.
 */
export function PersonCard({
  person,
  today,
  company,
  remembers,
  onMessage,
  onRecord,
  onMore,
  onWasThere,
}: {
  person: CarePerson
  today: string
  /** Who walks with them already: 'Hannah disciples them'. The one to ask first. */
  company?: string
  /** The database can save taps. */
  remembers: boolean
  onMessage: () => void
  onRecord: (action: FollowUpAction) => void
  onMore: () => void
  /** For people who may have been there all along. Asked first; a message waits under More. */
  onWasThere?: () => void
}) {
  const { latest } = person
  const name = callName(person)
  const settled = isSettled(person)
  const free = !latest || latest.action === "wrong_number"

  // "I'll say hello" goes away once it's tapped, so the cursor moves on to what they'll do.
  const mainButton = useRef<HTMLButtonElement>(null)
  const taken = useRef(false)
  useEffect(() => {
    if (taken.current) mainButton.current?.focus()
    taken.current = false
  }, [latest])
  function take() {
    taken.current = true
    onRecord("claimed")
  }

  return (
    <li
      className={cn(
        "rounded-xl border-2 p-3",
        isReached(person) ? "border-foreground bg-card" : "border-dashed border-foreground bg-card",
        settled && "border-solid border-border bg-muted",
      )}
    >
      <PersonLine person={person} detail={whyThem(person, today)} />
      {/* The line under it says so already. */}
      {company && latest?.action !== "disciples" && <p className="mt-2 text-[0.9375rem]">{company}</p>}
      {latest && (
        <p className="mt-2.5 text-[0.9375rem] font-bold">
          {whoHasIt(latest, today)}
          {settled && <span className="font-medium">. Off the list until they come again.</span>}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {settled ? (
          <Button variant="outline" size="sm" onClick={take} aria-label={`Keep ${name} on the list, I'll say hello`}>
            Keep them, I&apos;ll say hello
          </Button>
        ) : onWasThere ? (
          <Button ref={mainButton} variant="outline" size="sm" onClick={onWasThere} aria-haspopup="dialog" aria-label={`They were there: ${name}`}>
            They were there
          </Button>
        ) : (
          <>
            <Button ref={mainButton} variant="outline" size="sm" onClick={onMessage} aria-haspopup="dialog" aria-label={`Message ${name}`}>
              Message
            </Button>
            {remembers && free && (
              <Button variant="outline" size="sm" onClick={take} aria-label={`I'll say hello to ${name}`}>
                I&apos;ll say hello
              </Button>
            )}
          </>
        )}
        {remembers || onWasThere ? (
          <Button variant="ghost" size="sm" onClick={onMore} aria-haspopup="dialog" aria-label={`More about ${name}`} className="ml-auto px-3">
            More
          </Button>
        ) : (
          <Button variant="ghost" size="sm" asChild className="ml-auto px-3">
            <Link href={personHref(person.memberId, "follow-ups")} aria-label={`Open ${name}'s page`}>
              Their page
            </Link>
          </Button>
        )}
      </div>
    </li>
  )
}
