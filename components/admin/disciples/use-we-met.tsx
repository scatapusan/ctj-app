"use client"

import { useCallback, useEffect, useLayoutEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useConsole } from "@/components/admin/console"
import {
  asPerson,
  isIn,
  personIn,
  readingOf,
  withLifeline,
  withMeeting,
  withMeetingUndone,
  withoutMeeting,
  withoutPeople,
  withPerson,
} from "@/components/admin/disciples/changes"
import { dropMeeting, idOf, keepMeeting, recallMeeting, unsavedMeetings, type About, type Kept, type MeetingDraft } from "@/components/admin/disciples/meeting-draft"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { WeMetSheet } from "@/components/admin/disciples/we-met-sheet"
import { howManyThere, onDay, theNames, whoRecorded, youAnd } from "@/components/admin/disciples/words"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading } from "@/components/ui/skeleton"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { DisciplesResponse, Met } from "@/lib/api-types"
import { likelyDay, nextForTwo, whatTheyRead } from "@/lib/discipling-rules"
import { whenWas } from "@/lib/event-texts"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

/** A meeting that wasn't saved is worth more than a few seconds of somebody's attention. */
const NOT_SAVED_MS = 60_000
const notSaved = (whose: string, description: string, label: string, onClick: () => void) =>
  toast.error(`Not saved: ${whose}`, { description, duration: NOT_SAVED_MS, action: { label, onClick } })

/** A meeting was saved, changed or (null) is gone. */
type Tell = (id: string, met: Met | null) => void

/**
 * The pages that are on right now. A message stays up when its page is left, so
 * its buttons go to the page that's on by then.
 */
const showing = new Set<{ open: (about: About) => void; tell?: Tell }>()
const tell: Tell = (id, met) => showing.forEach((page) => page.tell?.(id, met))
/** To open on the next page that can. */
let wanted: About | null = null

const toDraft = ({ id, day, lifelineId, people, studyId, passage }: Met): MeetingDraft => ({ id, day, lifelineId, people, studyId, passage })
/** What's on file for an evening, and whoever this leader has tapped for it too. */
const withThese = (onFile: Met, { people, join, newcomers }: MeetingDraft): MeetingDraft => ({
  ...toDraft(onFile),
  people: [...new Set([...onFile.people, ...people])],
  join,
  newcomers,
})

/** 'Concepcion Lifeline', or 'You and Josh'. */
const whoseIs = ({ lifelineId, people }: MeetingDraft, data: DisciplesResponse) =>
  data.lifelines.find((one) => one.id === lifelineId)?.name ?? youAnd(people.flatMap((id) => personIn(data, id) ?? []))

/**
 * Whether this page has it as saved, or as good as: its answer got lost, or it's
 * still on its way. A new one is there or it isn't. A change is, when it says so.
 */
function isOnFile({ lifelines, people }: DisciplesResponse, { about, draft }: Kept): boolean {
  const met = [...lifelines.flatMap((one) => one.met), ...people.flatMap((one) => one.lastOneOnOne ?? [])].find((one) => one.id === draft.id)
  if (!met || !("earlier" in about)) return met !== undefined
  const samePeople = met.people.length === draft.people.length && met.people.every((one) => draft.people.includes(one))
  return samePeople && met.day === draft.day && met.studyId === draft.studyId && met.passage === draft.passage
}

/** The usual case, filled in. The id is made here, so a second try after a lost reply is still one meeting. */
function blank(about: Exclude<About, { earlier: Met }>, data: DisciplesResponse, me: string): MeetingDraft {
  const { today } = data
  if ("personId" in about) {
    const next = nextForTwo(data.studies, personIn(data, about.personId)!)
    return { id: newId(), day: today, lifelineId: null, people: [about.personId], studyId: next?.id ?? null, passage: next?.passage ?? null }
  }
  const lifeline = data.lifelines.find((one) => one.id === about.lifelineId)!
  const day = likelyDay(lifeline, lifeline.met.map((one) => one.day), today)
  const { study } = readingOf(lifeline, data)
  const people = isIn(lifeline, me) ? [me] : []
  return { id: newId(), day, lifelineId: lifeline.id, people, studyId: study?.id ?? null, passage: study?.passage ?? null }
}

/**
 * The "We met" sheet and everything behind it: it shows at once, can be undone,
 * and nothing tapped is lost when there's no signal. Render `sheet` once.
 */
export function useWeMet(
  { data, error, reload, change }: Disciples,
  /** For a page with its own list of meetings. */
  onMeeting?: Tell,
) {
  const router = useRouter()
  const { call, memberId: me } = useConsole()
  const [about, setAbout] = useState<About | null>(null)
  // As soon as it's on the screen. A moment later, and an Undo in between would miss it.
  useLayoutEffect(() => {
    const page = { open: setAbout, tell: onMeeting }
    showing.add(page)
    return () => void showing.delete(page)
  }, [onMeeting])
  useEffect(() => {
    if (wanted) setAbout(wanted)
    wanted = null
  }, [])
  const openIt = useCallback(
    (which: About) => {
      const [page] = showing
      if (page) return page.open(which)
      wanted = which
      router.push("/admin/disciples")
    },
    [router],
  )

  // The phone threw the page away before this could be saved. Without a word they'd think it was.
  useEffect(() => {
    if (!data) return
    for (const kept of unsavedMeetings(me)) {
      const { about, draft } = kept
      if (isOnFile(data, kept)) dropMeeting(me, about)
      else notSaved(whoseIs(draft, data), "Open it, and save it again.", "Open it", () => openIt(about))
    }
  }, [data, me, openIt])

  /** `was`: what this changes, as this phone has it. `leave`: who joined the Lifeline with it, for Undo. */
  const send = (draft: MeetingDraft, { was = null, leave }: { was?: Met | null; leave?: string[] } = {}) =>
    call("/api/admin/meetups", { method: "POST", body: { ...draft, was: was ? toDraft(was) : undefined, leave } })
  async function erase(id: string, leave?: string[]) {
    try {
      await call(`/api/admin/meetups/${id}`, { method: "DELETE", body: leave && { leave } })
    } catch (failure) {
      // It has gone already, and only the answer got lost.
      if (!(failure instanceof ApiFailure && failure.status === 404)) throw failure
    }
  }

  async function save(draft: MeetingDraft, which: About) {
    const before = data!
    const { today } = before
    const whose = whoseIs(draft, before)
    const earlier = "earlier" in which ? which.earlier : null
    const { join = [], newcomers = [], ...meeting } = draft
    const joined = join.length > 0 ? join : undefined
    const newPeople = newcomers.map(asPerson)
    const met: Met = { ...meeting, ledBy: earlier ? earlier.ledBy : me, recordedBy: earlier ? earlier.recordedBy : me }
    const undone = () => {
      change(withMeetingUndone(before, met, earlier))
      if (met.lifelineId) change(withLifeline(met.lifelineId, { leave: join }))
      tell(met.id, earlier)
    }
    const done = () => {
      for (const person of newPeople) change(withPerson(person))
      if (met.lifelineId) change(withLifeline(met.lifelineId, { join: join.map((memberId) => ({ memberId, role: "member" })) }))
      change(withMeeting(met))
      tell(met.id, met)
    }
    done()
    // Until the server has it. This page may never hear that it does.
    keepMeeting(me, { about: which, draft, tried: true, problem: null, day: today })
    try {
      await send(draft, { was: earlier })
    } catch (failure) {
      undone()
      change(withoutPeople(newPeople))
      const { offline = false, status, body } = failure instanceof ApiFailure ? failure : {}
      // Another leader was first. What they saved is what this page should show, and what there is to change now.
      if (status === 409) void reload()
      const onFile = earlier ? undefined : (body?.meeting as Met | undefined)
      if (onFile) {
        const next = { earlier: onFile }
        dropMeeting(me, which)
        keepMeeting(me, {
          about: next,
          draft: withThese(onFile, draft),
          tried: true,
          problem: "Not saved yet. Whoever you tapped is ticked here too. Check it, then save.",
          day: today,
        })
        const by = whoRecorded(onFile, before, me) ?? "Someone"
        return notSaved(whose, `${by} recorded ${onDay(onFile.day, today)} already. Open it to add yours.`, "Open it", () => openIt(next))
      }
      const problem = messageOf(failure)
      keepMeeting(me, { about: which, draft, tried: true, problem, day: today })
      if (offline) return notSaved(whose, problem, "Try again", () => void save(draft, which))
      return notSaved(whose, problem, "Open it", () => openIt(which))
    }
    dropMeeting(me, which)
    const namesOf = (ids: string[]) => theNames([...newPeople, ...before.people].filter((person) => ids.includes(person.memberId)))
    const read = whatTheyRead(met, before.studies)
    const summary = [met.lifelineId && howManyThere(met.people.length), read].filter(Boolean).join(", ")
    toast.success(`${whose} met ${whenWas(met.day, today)}`, {
      description: joined ? `${summary}. ${namesOf(joined)} ${joined.length === 1 ? "comes" : "come"} from now on.` : summary || undefined,
      action: {
        label: "Undo",
        onClick: async () => {
          undone()
          try {
            await (earlier ? send(toDraft(earlier), { was: met, leave: joined }) : erase(met.id, joined))
            // A name on file isn't what they took back, and only an admin takes someone off.
            if (newPeople.length > 0) toast.info(`${theNames(newPeople)} ${newPeople.length === 1 ? "is" : "are"} still on file`, { description: "Not in the Lifeline. An admin can delete them." })
          } catch (failure) {
            done()
            toast.error("It's still on file", { description: messageOf(failure) })
          }
          void reload()
        },
      },
    })
    // Who was there before this one was changed, only the server knows.
    if (earlier) void reload()
  }

  async function remove(met: Met) {
    const gone = () => {
      change(withoutMeeting(met.id))
      tell(met.id, null)
    }
    const putBack = () => {
      change(withMeeting(met))
      tell(met.id, met)
    }
    gone()
    dropMeeting(me, { earlier: met })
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
            gone()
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
    const { today } = data
    const kept = recallMeeting(me, about)
    // One from another day says "today" about that day, unless they tried to save it: then it's the day they meant.
    const again = kept && (kept.tried || kept.day === today) && !isOnFile(data, kept) ? kept : null
    return (
      // Tapping a face twice, to be sure, mustn't take them out again.
      <SteadyTaps>
        <WeMetSheet
          key={idOf(about)}
          data={data}
          begin={() => again?.draft ?? ("earlier" in about ? toDraft(about.earlier) : blank(about, data, me))}
          earlier={"earlier" in about ? about.earlier : null}
          problem={
            [
              again?.problem ?? (again?.tried && "This isn't saved yet."),
              again?.forgot && "Whoever you typed in as new isn't here anymore. Add them again.",
            ]
              .filter(Boolean)
              .join(" ") || null
          }
          onDraft={(draft) => keepMeeting(me, { about, draft, tried: again?.tried ?? false, problem: null, day: today })}
          onSave={(draft) => {
            setAbout(null)
            void save(draft, about)
          }}
          onInstead={(onFile, tapped) => {
            const next = { earlier: onFile }
            dropMeeting(me, about)
            if (tapped) keepMeeting(me, { about: next, draft: withThese(onFile, tapped), tried: false, problem: null, day: today })
            setAbout(next)
          }}
          onRemove={() => {
            setAbout(null)
            if ("earlier" in about) void remove(about.earlier)
          }}
          onClose={() => setAbout(null)}
        />
      </SteadyTaps>
    )
  }

  return { open: setAbout, sheet: sheet() }
}
