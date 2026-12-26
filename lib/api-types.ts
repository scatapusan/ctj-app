/**
 * What the API sends and the screens expect, in one place.
 * Types only: safe to import from both sides.
 */
import type { AgeGroup, CareKind, MilestoneKey } from "@/lib/insights"
import type { LoggedAction } from "@/lib/leader-log"
import type { Member } from "@/lib/types"

// ---- Public check-in -------------------------------------------------------------

export type AttendanceState = "none" | "registered" | "attended"

/** Someone who typed their own email or number, or is remembered on this phone. No surname, no photo. */
export interface KnownPerson {
  id: string
  firstName: string
  lastInitial: string
  state: AttendanceState
  /** When they came in, if they have. */
  attendedAt: string | null
  /** The how-many-eth person to arrive, if they have. */
  arrival: number | null
}

/** What goes on the pass. */
export interface PassInfo {
  memberId: string
  firstName: string
  lastInitial: string
  attendedAt: string
  /** They were already in before this tap. */
  already: boolean
  /** The how-many-eth person to arrive. */
  arrival: number | null
  group: AgeGroup | null
  /** This check-in is what put them on file. Nobody else is told "your first time": the old lists missed people. */
  firstTime: boolean
}

/**
 * For someone new who turned out to be on file: which of the things they've just
 * typed will find them next time. Null when none of them will.
 */
export type FindBy = "number" | "email" | "guardian" | null

// ---- Leader console --------------------------------------------------------------

export interface ConsoleEvent {
  id: string
  name: string
  description: string | null
  day: string
  startTime: string | null
  location: string | null
  mode: "checkin" | "retreat"
  /** Shown to the public. Off hides a cancelled event. */
  visible: boolean
  phase: "today" | "upcoming" | "past"
  attended: number
  /** Signed up and not marked. */
  registered: number
  headcount: number | null
  doorClosedAt: string | null
  doorClosedBy: string | null
  /** The names nearly match the headcount, so the list can be trusted. */
  complete: boolean
}

export interface DoorPerson {
  memberId: string
  attendanceId: string | null
  firstName: string
  lastName: string
  nickname: string | null
  photoUrl: string | null
  group: AgeGroup | null
  core: boolean
  /** Their first time, as far as we can tell. Older members with no record at all aren't: the lists used to miss people. */
  isNew: boolean
  state: AttendanceState
  attendedAt: string | null
  /** Last event they came to before this one. */
  lastSeen: { name: string; day: string } | null
  /** Came to one of the last three events. */
  recent: boolean
  /** Has a birthday between the last event and this one: greet them. */
  birthday: boolean
  /** Retreats only. */
  retreat: { category: "youth" | "ya" | null; hasGuardian: boolean } | null
}

export interface DoorResponse {
  event: ConsoleEvent
  people: DoorPerson[]
  /** False until the follow-ups migration is applied: the headcount can't be saved. */
  canSaveHeadcount: boolean
  /** The server's clock, as in DoorRefresh. */
  now: string
}

/** One row of the light refresh. Anyone not listed isn't in. */
export interface DoorMark {
  memberId: string
  attendanceId: string
  state: "registered" | "attended"
  attendedAt: string | null
}

/** The light refresh: who is in, and whether another leader has closed the door. */
export interface DoorRefresh {
  marks: DoorMark[]
  headcount: number | null
  doorClosedAt: string | null
  doorClosedBy: string | null
  /** The server's clock, so a phone set to the wrong time still marks people at the right one. */
  now: string
}

export interface MaybeSame {
  memberId: string
  name: string
  nickname: string | null
  lastSeen: { name: string; day: string } | null
}

/** Someone on file who is about to be made a leader, for an admin to say yes to. */
export interface LeaderToBe {
  memberId: string
  name: string
  age: number | null
  /** What they check in with now. Null for a guest, who has none. */
  email: string | null
}

export interface PersonBrief {
  memberId: string
  firstName: string
  lastName: string
  nickname: string | null
  photoUrl: string | null
  group: AgeGroup | null
  core: boolean
}

export interface Recap {
  event: ConsoleEvent
  youth: number
  ya: number
  /** Under 12. */
  kids: number
  noBirthday: number
  firstTimers: PersonBrief[]
  /** Hadn't been seen for two or more events, and came. */
  cameBack: PersonBrief[]
  birthdays: PersonBrief[]
  /** Under 18, or no birthday on file, with nobody to call. */
  noGuardian: number
  /** The next event, for the "see you there" message. */
  next: { name: string; day: string; startTime: string | null } | null
}

export type FollowUpAction = "claimed" | "messaged" | "replied" | "coming" | "not_now" | "moved" | "wrong_number"

export interface CarePerson extends PersonBrief {
  kind: CareKind
  steps: number
  last: { eventId: string; name: string; day: string } | null
  invitedBy: string | null
  /** The latest tap since they came onto the list. */
  latest: { action: FollowUpAction; by: string; at: string } | null
}

export interface FollowUpsResponse {
  /** False until the migration is applied: no memory of who reached out. */
  enabled: boolean
  firstTimers: CarePerson[]
  missing: CarePerson[]
  /** The lists were incomplete, so these people may well have been there. */
  unsure: CarePerson[]
  /** The fellowships `unsure` people can be added to, newest first. */
  recentEvents: { id: string; name: string; day: string; attended: number; headcount: number | null; complete: boolean }[]
  completeLists: number
}

export interface ContactResponse {
  /** Who a leader may message: the person, or for a minor their parent or guardian. */
  who: "self" | "guardian"
  name: string | null
  number: string | null
  /** A minor with nobody on file. The answer is to ask them in person. */
  missingGuardian: boolean
  message: string
}

export interface BirthdayItem extends PersonBrief {
  day: string
  inDays: number
  /** Only when it changes something: 18 (no longer a minor) or 23 (Youth to YA). */
  turning: 18 | 23 | null
}

export interface YearPoint {
  eventId: string
  name: string
  day: string
  attended: number
  firstTimers: number
  headcount: number | null
}

export interface HomeResponse {
  today: string
  /** Today's event, or the next one, or one whose door was never closed. */
  focus: { event: ConsoleEvent; why: "today" | "unclosed" | "next" } | null
  next: ConsoleEvent | null
  last: { event: ConsoleEvent; firstTimers: number; returning: number } | null
  year: YearPoint[]
  followUps: { waiting: number; people: CarePerson[] }
  birthdays: { until: string; untilEvent: string | null; people: BirthdayItem[] }
  /** Things an admin should tidy. Empty for core leaders. */
  checks: { id: string; text: string; href?: string }[]
}

export interface PersonListItem extends PersonBrief {
  guest: boolean
  admin: boolean
  steps: number
  lastSeen: { name: string; day: string } | null
  kind: CareKind
  milestones: Record<MilestoneKey, boolean>
}

export interface PersonDetail {
  /** Everything on the profile except the PIN. */
  member: Member & { invited_by?: string | null; photo_path: string | null }
  group: AgeGroup | null
  age: number | null
  minor: boolean
  /**
   * Who to call when their profile doesn't say: the parent or guardian from
   * their latest retreat sign-up. Null when there's nobody there either.
   */
  signUpGuardian: { name: string | null; number: string } | null
  steps: number
  kind: CareKind
  attendance: { attendanceId: string; eventId: string; eventName: string; day: string; state: "registered" | "attended"; at: string }[]
  /** Everything held in the last twelve months, oldest first, for the year strip. */
  year: { eventId: string; name: string; day: string; came: boolean }[]
  /** Still on the starter PIN: they'll choose one the first time they open their profile. */
  pinUnset: boolean
  followUps: { action: FollowUpAction; by: string; at: string }[]
  /** A Google Sheet is connected to this server, so there is a copy of this in it. */
  sheet: boolean
}

/** What became of the copy in the Google Sheet when someone was deleted. */
export type SheetCopy = "none" | "removed" | "left"

export interface LogEntry {
  id: string
  at: string
  by: string
  action: LoggedAction
  /** Null when it wasn't about a person, or they've since been deleted. */
  person: string | null
  event: string | null
}

export interface LogResponse {
  /** False until the migration is applied. */
  enabled: boolean
  entries: LogEntry[]
}

/** Leftovers from the old app, for the admin tools page. */
export interface RepairsResponse {
  birthdays: {
    /** Still undecided. */
    count: number
    /** Everyone imported, while any are undecided. `edited`: changed since, so it may be right already. */
    people: {
      memberId: string
      name: string
      /** As saved now, 'yyyy-mm-dd'. Sent back to move it, so a date can't be moved twice. */
      birthdate: string
      stored: string
      probably: string
      edited: boolean
    }[]
  }
  photos: { count: number }
  /** A Google Sheet is connected to this server. */
  sheet: boolean
}

/** What became of the photos that were still on the old app. */
export interface PhotosBroughtOver {
  done: number
  failed: { memberId: string; name: string }[]
}
