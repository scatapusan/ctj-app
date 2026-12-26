"use client"

import { useState } from "react"
import { useConsole } from "@/components/admin/console"
import { personIn, readingOf, withLifeline, withMeeting, withMeetingUndone, withoutMeeting, withPerson } from "@/components/admin/disciples/changes"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { WeMetSheet, type MeetingDraft } from "@/components/admin/disciples/we-met-sheet"
import { howManyThere, youAnd } from "@/components/admin/disciples/words"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading } from "@/components/ui/skeleton"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { DisciplesResponse, Met } from "@/lib/api-types"
import { meetsOn, nextForTwo, nextMeets, whatTheyRead } from "@/lib/discipling-rules"
import { whenWas } from "@/lib/event-texts"
import { addDays } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

/** A meeting that wasn't saved is worth more than a few seconds of somebody's attention. */
const NOT_SAVED_MS = 60_000

/** Which meeting it's about: a Lifeline's, two people's, or one that's on file and has to be put right. */
type About = { lifelineId: string } | { personId: string } | { earlier: Met }

/**
 * What a leader had filled in when the sheet closed, or when it couldn't be
 * saved. Seven names tapped on somebody's stairs shouldn't have to be tapped
 * again. By leader, for a phone that two of them sign in on.
 */
const kept = new Map<string, { draft: MeetingDraft; problem: string | null; day: string }>()

const toDraft = ({ id, day, lifelineId, people, studyId, passage }: Met): MeetingDraft => ({ id, day, lifelineId, people, studyId, passage })

/** The usual case, filled in. The id is made here, so a second try after a lost reply is still one meeting. */
function blank(about: Exclude<About, { earlier: Met }>, data: DisciplesResponse, me: string): MeetingDraft {
  const { today } = data
  if ("personId" in about) {
    const next = nextForTwo(data.studies, personIn(data, about.personId)!)
    return { id: newId(), day: today, lifelineId: null, people: [about.personId], studyId: next?.id ?? null, passage: next?.passage ?? null }
  }
  const lifeline = data.lifelines.find((one) => one.id === about.lifelineId)!
  const next = nextMeets(lifeline, today)
  const lastTime = next && addDays(next, -7)
  // The morning after, it's about last night. Unless last night is on file already.
  const day = lastTime && !meetsOn(lifeline, today) && (lifeline.met[0]?.day ?? "") < lastTime ? lastTime : today
  const { study } = readingOf(lifeline, data)
  const people = lifeline.people.some((person) => person.memberId === me) ? [me] : []
  return { id: newId(), day, lifelineId: lifeline.id, people, studyId: study?.id ?? null, passage: study?.passage ?? null }
}

/**
 * The "We met" sheet and everything behind it: it shows at once, can be undone,
 * and nothing typed is lost when there's no signal. Render `sheet` once.
 */
export function useWeMet(
  { data, error, reload, change }: Disciples,
  /** Told as well when a meeting is saved, changed or (null) gone, for a page with its own list of them. */
  onMeeting?: (id: string, met: Met | null) => void,
) {
  const { call, memberId: me } = useConsole()
  const changeLifeline = useLifelines({ change })
  const [about, setAbout] = useState<About | null>(null)
  const keyOf = (which: About) => `${me} ${"earlier" in which ? which.earlier.id : "lifelineId" in which ? which.lifelineId : which.personId}`

  const send = (draft: MeetingDraft) => call("/api/admin/meetups", { method: "POST", body: draft })
  const erase = (id: string) => call(`/api/admin/meetups/${id}`, { method: "DELETE" })
  const whose = ({ lifelineId, people }: MeetingDraft) =>
    data!.lifelines.find((one) => one.id === lifelineId)?.name ?? youAnd(people.flatMap((id) => personIn(data!, id) ?? []))

  async function save(draft: MeetingDraft, which: About) {
    const before = data!
    const earlier = "earlier" in which ? which.earlier : null
    const met: Met = { ...draft, ledBy: earlier ? earlier.ledBy : me, recordedBy: earlier ? earlier.recordedBy : me }
    const undone = () => {
      change(withMeetingUndone(before, met, earlier))
      onMeeting?.(met.id, earlier)
    }
    const done = () => {
      change(withMeeting(met))
      onMeeting?.(met.id, met)
    }
    done()
    try {
      await send(draft)
    } catch (failure) {
      undone()
      const problem = messageOf(failure)
      kept.set(keyOf(which), { draft, problem, day: before.today })
      const offline = failure instanceof ApiFailure && failure.offline
      // Another leader was first. What they saved is what this page should show.
      if (failure instanceof ApiFailure && failure.status === 409) void reload()
      toast.error(`Not saved: ${whose(draft)}`, {
        description: problem,
        duration: NOT_SAVED_MS,
        action: offline ? { label: "Try again", onClick: () => void save(draft, which) } : { label: "Open it", onClick: () => setAbout(which) },
      })
      return
    }
    kept.delete(keyOf(which))
    const read = whatTheyRead(met, before.studies)
    toast.success(`${whose(draft)} met ${whenWas(met.day, before.today)}`, {
      description: [met.lifelineId && howManyThere(met.people.length), read].filter(Boolean).join(", ") || undefined,
      action: {
        label: "Undo",
        onClick: async () => {
          undone()
          try {
            await (earlier ? send(toDraft(earlier)) : erase(met.id))
          } catch (failure) {
            done()
            toast.error("It's still on file", { description: messageOf(failure) })
          }
        },
      },
    })
    // Who was there before this one was changed, only the server knows.
    if (earlier) void reload()
  }

  async function remove(met: Met) {
    const putBack = () => {
      change(withMeeting(met))
      onMeeting?.(met.id, met)
    }
    change(withoutMeeting(met.id))
    onMeeting?.(met.id, null)
    try {
      await erase(met.id)
    } catch (failure) {
      putBack()
      toast.error("It's still on file", { description: messageOf(failure) })
      return
    }
    toast.success("Meeting removed", {
      action: {
        label: "Undo",
        onClick: async () => {
          putBack()
          try {
            await send(toDraft(met))
          } catch (failure) {
            change(withoutMeeting(met.id))
            onMeeting?.(met.id, null)
            toast.error("Couldn't put it back", { description: messageOf(failure) })
          }
        },
      },
    })
    void reload()
  }

  function sheet() {
    if (!about) return null
    if (!data) {
      return (
        <Sheet open onClose={() => setAbout(null)} title="We met">
          {error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading who's in it" />}
        </Sheet>
      )
    }
    const known = kept.get(keyOf(about))
    // Yesterday's is out of date: it says "today" about another day.
    const again = known?.day === data.today ? known : null
    return (
      // Tapping a face twice, to be sure, mustn't take them out again.
      <SteadyTaps>
        <WeMetSheet
          key={keyOf(about)}
          data={data}
          begin={() => again?.draft ?? ("earlier" in about ? toDraft(about.earlier) : blank(about, data, me))}
          correcting={"earlier" in about}
          problem={again?.problem ?? null}
          onSave={(draft) => {
            setAbout(null)
            void save(draft, about)
          }}
          onRemove={() => {
            setAbout(null)
            if ("earlier" in about) void remove(about.earlier)
          }}
          onJoined={(lifeline, person) => void changeLifeline(lifeline, { join: [{ memberId: person.memberId, role: "member" }] })}
          onAdded={(lifeline, person) => {
            change(withPerson(person))
            change(withLifeline(lifeline.id, { join: [{ memberId: person.memberId, role: "member" }] }))
          }}
          onClose={(draft) => {
            setAbout(null)
            if (draft) kept.set(keyOf(about), { draft, problem: null, day: data.today })
          }}
        />
      </SteadyTaps>
    )
  }

  return { open: setAbout, sheet: sheet() }
}
