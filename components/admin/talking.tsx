"use client"

import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { withLastTimes, withTalk } from "@/components/admin/disciples/changes"
import { change, personNow, reload } from "@/components/admin/disciples/use-disciples"
import { onDay } from "@/components/admin/disciples/words"
import { callName } from "@/components/admin/person-line"
import { TalkedWhenSheet } from "@/components/public/me/talked-when"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { DisciplePerson, HowTalked } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

/**
 * "We talked", from any page of the console. It shows at once, and its message
 * can take it back or put it on another day, also from the page after this one.
 * The same person on the same day in the same way is one talk, however often
 * it's tapped, and whether or not we heard back the first time.
 */

/** Whom it was with. */
export type Whom = Pick<DisciplePerson, "memberId" | "firstName" | "nickname" | "minor">

export interface Noted {
  id: string
  person: Whom
  how: HowTalked
  day: string
}

interface Listener {
  noted: (talk: Noted) => void
  /** Taken back, or it couldn't be saved. */
  gone: (talk: Noted) => void
}
/** The pages that are on right now and have talks of their own on them. What Disciples shows changes by itself. */
const listening = new Set<Listener>()

/** For a page that shows talks in its own way. */
export function useHearTalks(listener: Listener) {
  const latest = useRef(listener)
  useLayoutEffect(() => {
    latest.current = listener
  })
  useLayoutEffect(() => {
    const one: Listener = { noted: (talk) => latest.current.noted(talk), gone: (talk) => latest.current.gone(talk) }
    listening.add(one)
    return () => void listening.delete(one)
  }, [])
}

/** What this leader noted since they opened the app, by whom, when and how. `before` is how the person stood then. */
const known = new Map<string, { id: string; before: DisciplePerson | null; sending: boolean }>()

/** Asks which day it was, after all. Without an answer it stays as it is. Always there: see TalkHost. */
let askWhen: ((person: Whom, answered: (day: string | null) => void) => void) | null = null

const SAID: Record<HowTalked, string> = { talked: "You talked with", called: "You called", messaged: "You messaged" }
/** For anyone under 18 it was their parent who got the message, or the call. */
const whom = (person: Whom, how: HowTalked) => (person.minor && how !== "talked" ? `${callName(person)}'s parent` : callName(person))

type Call = ReturnType<typeof useConsole>["call"]

/** Without a day it's now, whatever day this phone thinks it is. Resolves to whether it was saved. */
async function note({ call, me }: { call: Call; me: string }, person: Whom, how: HowTalked, chosen?: string): Promise<boolean> {
  const now = chosen === undefined
  let day = chosen ?? manilaDay()
  const key = [me, person.memberId, how, day].join()
  const earlier = known.get(key)
  if (earlier?.sending) return false
  const one = { id: earlier?.id ?? newId(), before: earlier?.before ?? personNow(person.memberId), sending: true }
  known.set(key, one)

  const talk = (): Noted => ({ id: one.id, person, how, day })
  function show() {
    change(withTalk(person.memberId, { day, how, by: me }))
    listening.forEach((page) => page.noted(talk()))
  }
  function hide() {
    if (one.before) change(withLastTimes(one.before))
    listening.forEach((page) => page.gone(talk()))
  }

  show()
  try {
    const saved = await call<{ id: string; day: string }>("/api/admin/talks", { method: "POST", body: { id: one.id, personId: person.memberId, day, how, now } })
    // Noted before, on another phone or in another tab. Or it's another day than this phone thinks.
    if (saved.id !== one.id || saved.day !== day) {
      hide()
      one.id = saved.id
      day = saved.day
      show()
    }
  } catch (failure) {
    hide()
    // The database can't remember this yet. After a message or a call, that isn't what they're here for.
    if (how !== "talked" && failure instanceof ApiFailure && failure.status === 409) return false
    // It may have been saved, and only the answer got lost. So a second try goes by the same id.
    toast.error(`Not saved for ${callName(person)}`, {
      description: messageOf(failure),
      action: { label: "Try again", onClick: () => void note({ call, me }, person, how, chosen) },
    })
    return false
  } finally {
    one.sending = false
  }

  async function undo() {
    hide()
    await remove()
  }
  async function remove() {
    try {
      await call("/api/admin/talks", { method: "DELETE", body: { id: one.id } })
      known.delete(key)
      // What there was before it, the server knows best.
      void reload()
    } catch (failure) {
      show()
      toast.error("Couldn't undo that", { description: messageOf(failure), action: { label: "Try again", onClick: () => void undo() } })
    }
  }
  const notToday = {
    label: "Not today",
    onClick: () =>
      askWhen?.(person, async (instead) => {
        // They closed it, or it was today after all. It still says so, and can still be taken back.
        if (instead === null) return tell()
        hide()
        // First the right day, and only then does this one go. Whatever the signal does in between, they did talk.
        if (await note({ call, me }, person, how, instead)) return remove()
        show()
        tell()
      }),
  }
  function tell() {
    toast.success(`${SAID[how]} ${whom(person, how)} ${now ? "today" : onDay(day, manilaDay())}`, {
      // A second one about the same talk takes the place of the first.
      id: one.id,
      action: { label: "Undo", onClick: () => void undo() },
      other: how === "talked" && now && askWhen ? notToday : undefined,
    })
  }
  tell()
  return true
}

/** Today, unless they say otherwise. */
export type Say = (person: Whom, how?: HowTalked, day?: string) => Promise<boolean>

export function useSay(): Say {
  const { call, memberId: me } = useConsole()
  return useCallback((person, how = "talked", day) => note({ call, me }, person, how, day), [call, me])
}

/** In the console's frame, so that "Not today" can still ask when the page it was tapped on has gone. */
export function TalkHost() {
  const [asking, setAsking] = useState<{ person: Whom; today: string; answered: (day: string | null) => void } | null>(null)
  useLayoutEffect(() => {
    askWhen = (person, answered) => setAsking({ person, today: manilaDay(), answered })
    return () => {
      askWhen = null
    }
  }, [])
  if (!asking) return null
  function answer(day: string | null) {
    setAsking(null)
    asking!.answered(day)
  }
  return <TalkedWhenSheet name={callName(asking.person)} today={asking.today} onClose={() => answer(null)} onDay={(day) => answer(day ?? null)} />
}
