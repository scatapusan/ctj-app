import type { Met, Newcomer } from "@/lib/api-types"
import { dropDraft, keepDraft, recallDraft } from "@/lib/use-draft"

/** What the form holds, and what is sent. */
export interface MeetingDraft extends Pick<Met, "id" | "day" | "lifelineId" | "people" | "studyId" | "passage"> {
  /** Of whoever was there and isn't in this Lifeline: who comes from now on. The others were visiting. */
  join?: string[]
  /** Who isn't on file yet. They go on file with the meeting. */
  newcomers?: Newcomer[]
}

/** Which meeting it's about: a Lifeline's, two people's, or one that's on file and has to be put right. */
export type About = { lifelineId: string } | { personId: string } | { earlier: Met }

/**
 * What a leader has filled in and isn't saved yet. Seven names tapped on
 * somebody's stairs shouldn't have to be tapped again.
 *
 * It's in this tab's storage as well as in memory, because phones throw away a
 * page that's in the background. By leader, for a phone that two of them sign in
 * on, and with ids only, never a name: it stays there after they've signed out.
 * So whoever isn't on file yet is only in memory.
 */
export interface Kept {
  about: About
  draft: MeetingDraft
  /** They've tapped Save, and the server hasn't said that it was. */
  tried: boolean
  /** What it said instead. Only as long as the page is on: hours later, "no signal" isn't why. */
  problem: string | null
  /** The day it was then. */
  day: string
  /** Someone who isn't on file yet was typed in, and isn't in it anymore. */
  forgot?: boolean
}

const here = new Map<string, Kept>()

const ofLeader = (leaderId: string) => `ctj-we-met-${leaderId}-`
export const idOf = (about: About) => ("earlier" in about ? about.earlier.id : "lifelineId" in about ? about.lifelineId : about.personId)
const keyOf = (leaderId: string, about: About) => ofLeader(leaderId) + idOf(about)

/** On someone's own page a meeting comes with the names in it. */
const onlyIds = ({ id, day, lifelineId, people, studyId, passage, ledBy, recordedBy }: Met): Met => ({ id, day, lifelineId, people, studyId, passage, ledBy, recordedBy })

export function keepMeeting(leaderId: string, kept: Kept): void {
  const { about } = kept
  const key = keyOf(leaderId, about)
  here.set(key, kept)
  const { newcomers = [], ...draft } = kept.draft
  const known = (ids: string[]) => ids.filter((id) => !newcomers.some((one) => one.id === id))
  keepDraft(key, {
    ...kept,
    about: "earlier" in about ? { earlier: onlyIds(about.earlier) } : about,
    draft: { ...draft, people: known(draft.people), join: draft.join && known(draft.join) },
    problem: null,
    forgot: newcomers.length > 0,
  } satisfies Kept)
}

export function dropMeeting(leaderId: string, about: About): void {
  const key = keyOf(leaderId, about)
  here.delete(key)
  dropDraft(key)
}

export const recallMeeting = (leaderId: string, about: About): Kept | null =>
  here.get(keyOf(leaderId, about)) ?? recallDraft<Kept>(keyOf(leaderId, about))

/** What they had tapped Save on when the phone threw the page away. Each one is given once. */
export function unsavedMeetings(leaderId: string): Kept[] {
  return storedKeys().flatMap((key) => {
    const kept = key.startsWith(ofLeader(leaderId)) && !here.has(key) ? recallDraft<Kept>(key) : null
    if (!kept?.tried) return []
    here.set(key, kept)
    return [kept]
  })
}

function storedKeys(): string[] {
  try {
    return Object.keys(window.sessionStorage)
  } catch {
    // Blocked, so nothing was kept there either.
    return []
  }
}
