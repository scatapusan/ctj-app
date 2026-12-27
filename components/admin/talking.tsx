"use client"

import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { withLastTimes, withTalk } from "@/components/admin/disciples/changes"
import { change, personNow, reload } from "@/components/admin/disciples/use-disciples"
import { onDay } from "@/components/admin/disciples/words"
import { callName } from "@/components/admin/person-line"
import { SAME_GO_MS, TalkedWhenSheet } from "@/components/public/me/talked-when"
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

interface Known {
  id: string
  /** How the person stood before it. */
  before: DisciplePerson | null
  /** On its way. Resolves to whether it was saved. */
  sending?: Promise<boolean>
  /** We heard back: when, and how to say so again. */
  saved?: { at: number; tell: () => void }
  /** It's being taken back. A tap in the meantime waits for that, and is a new one. */
  leaving?: Promise<void>
  /** When it got no answer. It may have been saved all the same. */
  lost?: { at: number; day: string }
}
/** What this leader noted since they opened the app, by whom, when and how. */
const known = new Map<string, Known>()
/** For as long as its message is up, a second tap is the same tap. */
const STILL_UP_MS = 10_000

/** Asks which day it was, after all. Without an answer it stays as it is. Always there: see TalkHost. */
let askWhen: ((person: Whom, today: string, answered: (day: string | null) => void) => void) | null = null

const SAID: Record<HowTalked, string> = { talked: "You talked with", called: "You called", messaged: "You messaged" }
/** For anyone under 18 it was their parent who got the message, or the call. */
const whom = (person: Whom, how: HowTalked) => (person.minor && how !== "talked" ? `${callName(person)}'s parent` : callName(person))

type Leader = { call: ReturnType<typeof useConsole>["call"]; me: string }

interface More {
  /** The day it is at the church, when a phone may think otherwise. */
  today?: string
  /** For whoever has more to say about it than "Not saved". */
  onFailed?: (why: string) => void
}

const keyOf = ({ me }: Leader, { memberId }: Whom, how: HowTalked, day: string) => [me, memberId, how, day].join()

/** They've said by now that it was another day, so whatever got no answer goes, if it was saved after all. */
function dropTheOthers(leader: Leader, person: Whom, how: HowTalked, saved: Known) {
  for (const [key, { id, lost }] of known) {
    if (!lost || id === saved.id || !key.startsWith(keyOf(leader, person, how, ""))) continue
    known.delete(key)
    toast.dismiss(id)
    if (Date.now() - lost.at < SAME_GO_MS) void drop(id, lost.day)
  }
  async function drop(id: string, day: string) {
    try {
      await leader.call("/api/admin/talks", { method: "DELETE", body: { id } })
    } catch (failure) {
      toast.error(`It may say ${onDay(day, manilaDay())} for ${callName(person)} as well`, {
        id,
        description: messageOf(failure),
        action: { label: "Try again", onClick: () => void drop(id, day) },
      })
    }
  }
}

/** Without a day it's now, whatever day this phone thinks it is. Resolves to whether it was saved. */
function note(leader: Leader, person: Whom, how: HowTalked, chosen?: string, more: More = {}): Promise<boolean> {
  const key = keyOf(leader, person, how, chosen ?? manilaDay())
  const earlier = known.get(key)
  if (earlier?.sending) return earlier.sending
  if (earlier?.leaving) return earlier.leaving.then(() => note(leader, person, how, chosen, more))
  if (earlier?.saved && Date.now() - earlier.saved.at < STILL_UP_MS) {
    earlier.saved.tell()
    return Promise.resolve(true)
  }
  // It may have been saved, and only the answer got lost: then a second try goes by the same id.
  // If the answer did come, this is a tap of its own, and the server knows whether it's on file still.
  const one: Known = earlier && !earlier.saved ? earlier : { id: newId(), before: personNow(person.memberId) }
  known.set(key, one)
  one.sending = save(leader, person, how, chosen, more, one).finally(() => (one.sending = undefined))
  return one.sending
}

async function save(leader: Leader, person: Whom, how: HowTalked, chosen: string | undefined, { today, onFailed }: More, one: Known): Promise<boolean> {
  const { call, me } = leader
  const now = chosen === undefined
  let day = chosen ?? manilaDay()

  const talk = (): Noted => ({ id: one.id, person, how, day })
  function show() {
    change(withTalk(person.memberId, { day, how, by: me }))
    listening.forEach((page) => page.noted(talk()))
  }
  function hide() {
    if (one.before) change(withLastTimes(one.before))
    listening.forEach((page) => page.gone(talk()))
  }

  one.lost = undefined
  show()
  /** From this morning, from another phone, or from a tab that's closed by now. This tap changed nothing, so there's nothing to take back. */
  let wasThere = false
  try {
    const saved = await call<{ id: string; day: string }>("/api/admin/talks", { method: "POST", body: { id: one.id, personId: person.memberId, day, how, now } })
    wasThere = saved.id !== one.id
    // Or it's another day than this phone thinks.
    if (wasThere || saved.day !== day) {
      hide()
      known.delete(keyOf(leader, person, how, day))
      one.id = saved.id
      day = saved.day
      known.set(keyOf(leader, person, how, day), one)
      show()
    }
  } catch (failure) {
    hide()
    // The database can't remember this yet. After a message or a call, that isn't what they're here for.
    if (how !== "talked" && failure instanceof ApiFailure && failure.status === 409) {
      // Follow-ups could remember a message before it, and then nobody else writes to the same parent.
      if (how === "messaged") void call("/api/admin/follow-ups", { method: "POST", body: { id: one.id, memberId: person.memberId, action: how } }).catch(() => {})
      return false
    }
    one.lost = { at: Date.now(), day }
    if (onFailed) onFailed(messageOf(failure))
    else
      toast.error(`Not saved for ${callName(person)}`, {
        id: one.id,
        description: messageOf(failure),
        action: { label: "Try again", onClick: () => void note(leader, person, how, chosen) },
      })
    return false
  }

  function undo() {
    hide()
    leave(remove)
  }
  function leave(work: () => Promise<void>) {
    one.leaving = work().finally(() => (one.leaving = undefined))
  }
  async function remove() {
    try {
      await call("/api/admin/talks", { method: "DELETE", body: { id: one.id } })
      known.delete(keyOf(leader, person, how, day))
      // What there was before it, the server knows best.
      void reload()
    } catch (failure) {
      show()
      toast.error("Couldn't undo that", { description: messageOf(failure), action: { label: "Try again", onClick: undo } })
    }
  }
  /** First the right day, and only then does this one go. Whatever the signal does in between, they did talk. */
  const moveTo = (instead: string) => leave(() => move(instead))
  async function move(instead: string) {
    hide()
    const onFailed = (why: string) => {
      show()
      // In place of "You talked today", and a second try does all of it.
      toast.error(`Not saved for ${callName(person)}`, {
        id: one.id,
        description: `${why} It still says today.`,
        action: { label: "Try again", onClick: () => moveTo(instead) },
      })
    }
    if (await note(leader, person, how, instead, { today: day, onFailed })) await remove()
  }
  /** One that was on file already is about another talk, and stays. */
  const addAnother = (other: string) => void note(leader, person, how, other, { today: day })

  const asks = how === "talked" && now
  function tell() {
    const message = `${SAID[how]} ${whom(person, how)} ${now ? "today" : onDay(day, today ?? manilaDay())}`
    // A second message about the same talk takes the place of the first. Nobody has to answer: then it stays as it says.
    const ask = (answered: (day: string) => void) => () => askWhen?.(person, day, (other) => (other === null || other === day ? tell() : answered(other)))
    if (wasThere) toast.success(message, { id: one.id, description: "That was on file already.", action: asks && askWhen ? { label: "Another day", onClick: ask(addAnother) } : undefined })
    else
      toast.success(message, {
        id: one.id,
        action: { label: "Undo", onClick: undo },
        other: asks && askWhen ? { label: "Not today", onClick: ask(moveTo) } : undefined,
      })
  }
  one.saved = { at: Date.now(), tell }
  tell()
  dropTheOthers(leader, person, how, one)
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
    askWhen = (person, today, answered) => setAsking({ person, today, answered })
    return () => {
      askWhen = null
    }
  }, [])
  if (!asking) return null
  function answer(day: string | null) {
    setAsking(null)
    asking!.answered(day)
  }
  return <TalkedWhenSheet name={callName(asking.person)} today={asking.today} justAsked onClose={() => answer(null)} onDay={(day) => answer(day ?? null)} />
}
