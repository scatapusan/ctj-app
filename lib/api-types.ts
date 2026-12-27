/**
 * What the API sends and the screens expect, in one place.
 * Types only: safe to import from both sides.
 */
import type { AgeGroup, CareKind, MilestoneKey } from "@/lib/insights"
import type { LoggedAction } from "@/lib/leader-log"
import type { PrayersWaiting } from "@/lib/prayer-types"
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
  /** Checked in in this browser, and the doors aren't open yet: it can still be taken back here. */
  mine?: true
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
  /** Made in this browser, and the doors aren't open yet: it can still be taken back here. */
  mine?: boolean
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
  /** The lesson for that day, from our library. */
  studyId: string | null
  /** The Bible passage for that day. The lesson's own, when there is a lesson. */
  passage: string | null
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
  /** A core leader already, about to be an admin. They keep their PIN. */
  leads: boolean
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

export type FollowUpAction =
  | "claimed" | "messaged" | "replied" | "coming" | "not_now" | "moved" | "wrong_number"
  /** The leader who tapped it disciples them now, or put them in a Lifeline. */
  | "disciples" | "lifeline"

export interface CarePerson extends PersonBrief {
  minor: boolean
  kind: CareKind
  steps: number
  last: { eventId: string; name: string; day: string } | null
  invitedBy: string | null
  /** The latest tap since they came onto the list, or when somebody has called or talked with them since. */
  latest: { action: FollowUpAction | HowTalked; by: string; at: string } | null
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
  minor: boolean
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

/** Somebody this leader disciples, on Home when it's been a while. */
export interface WaitingDisciple extends PersonBrief {
  minor: boolean
  /** The last talk on record, with the name of whoever it was: "You" for this leader. */
  talked: { day: string; how: Talked["how"]; by: string | null } | null
}

export interface HomeResponse {
  today: string
  /** Today's event, or the next one, or one whose door was never closed. */
  focus: { event: ConsoleEvent; why: "today" | "unclosed" | "next"; /** It has no start time, and could have one. */ noTime?: boolean } | null
  next: (ConsoleEvent & { noTime?: boolean }) | null
  /** On right now as well, or today at a time that nobody has written down. Each has a door of its own, and a list. */
  alsoOn?: { id: string; name: string; when: "on right now" | "today" | "tonight" }[]
  last: { event: ConsoleEvent; firstTimers: number; returning: number } | null
  year: YearPoint[]
  followUps: { waiting: number; people: CarePerson[] }
  birthdays: { until: string; untilEvent: string | null; people: BirthdayItem[] }
  /** Their disciples with no talk on record in two weeks, whoever has waited longest first. The first few of them. */
  disciples: { waiting: number; people: WaitingDisciple[] }
  /** Lifelines this leader leads that meet today. */
  lifelinesToday: LifelineToday[]
  prayers: PrayersWaiting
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
  /** Every time a leader noted that they talked with them, newest first. */
  talks: TalkedWith[]
  /** Null until the discipleship update is applied. */
  discipling: PersonDiscipling | null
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

// ---- Bible study -----------------------------------------------------------------

/** What a lesson says. The title and the passage are always there. */
export interface StudyText {
  title: string
  /** As people write it: 'John 15:1-8', or several: 'Proverbs 13:20; 17:17'. */
  passage: string
  series: string | null
  /** The one thing to go home with. */
  bigIdea: string | null
  /** An easy question to start with. */
  opener: string | null
  questions: string[]
  /** Something to do this week. */
  liveIt: string | null
  prayer: string | null
  /** One reference: 'John 15:5'. */
  memoryVerse: string | null
  /** For whoever is leading. */
  leaderNotes: string | null
}

/** A lesson in a list. */
export interface StudyBrief {
  id: string
  slug: string
  title: string
  passage: string
  series: string | null
  bigIdea: string | null
}

/** A lesson in our own library, as leaders see it. */
export interface Study extends StudyText {
  id: string
  /** In its address: /study/talking-with-god. It never changes, so shared links keep working. */
  slug: string
  /** Its place in its series, from 1. */
  position: number | null
  /** The ready-made lesson it began as, if it did. */
  starter: string | null
  /** Shown on the Study page. Off is a draft. */
  published: boolean
  updatedAt: string
}

/** In the leaders' list of lessons. */
export interface StudyRow extends StudyBrief {
  position: number | null
  starter: string | null
  published: boolean
}

export interface StudiesResponse {
  /** False until the discipleship and Bible study update is applied. */
  enabled: boolean
  /** Our library: series together, each in its own order. */
  studies: StudyRow[]
  /** This week's lesson. */
  thisWeekId: string | null
}

// ---- Discipleship ----------------------------------------------------------------

export interface DiscipleLink {
  disciplerId: string
  discipleId: string
  /** 'prospect' is someone they hope to disciple. */
  kind: "disciple" | "prospect"
}

export type LifelineRole = "leader" | "co_leader" | "member"

export interface Lifeline {
  id: string
  name: string
  /** 0 is Sunday. Null when it moves around. */
  day: number | null
  startTime: string | null
  place: string | null
  /** What they're reading, when it isn't this week's lesson. */
  studyId: string | null
  /** False once it has closed. What it did is kept. */
  active: boolean
  people: { memberId: string; role: LifelineRole }[]
}

/** A time people met: a Lifeline, or a discipler with a disciple. That it happened, never what was said. */
export interface Met {
  id: string
  day: string
  /** Null for one on one. */
  lifelineId: string | null
  /** Null when they're no longer on file. */
  ledBy: string | null
  /** Who typed it in. They may change it, and so may whoever leads. */
  recordedBy: string | null
  studyId: string | null
  passage: string | null
  people: string[]
}

export interface LifelineWithMeetings extends Lifeline {
  /** The latest times it met, newest first. */
  met: Met[]
  /** There are more on file than those. */
  earlier: boolean
  /** The last day it read each lesson, however long ago, by the lesson's id. */
  read: Record<string, string>
}

/** Someone who was at a Lifeline and isn't on file yet. The form makes their id, and they keep it. */
export interface Newcomer {
  id: string
  first_name: string
  last_name: string
  contact_number: string | null
}

/** How a leader reached out: in person, in a call, or in a message. */
export type HowTalked = "talked" | "called" | "messaged"

export interface Talked {
  day: string
  /** 'met' comes from "We met", one on one. */
  how: HowTalked | "met"
  /** Who did. Null when they're no longer on file. */
  by: string | null
}

/** A leader's note of a talk, on the page of whoever they talked with. */
export interface TalkedWith {
  id: string
  /** Tapped under Follow-ups, and taken back there. */
  followUp?: true
  day: string
  how: HowTalked
  /** Null when that leader is no longer on file. */
  by: { memberId: string; name: string } | null
}

export interface DisciplePerson extends PersonBrief {
  /** Under 18, or no birthday on file. */
  minor: boolean
  guest: boolean
  /** Core or admin. They can take anyone, and aren't waiting for a discipler themselves. */
  leader: boolean
  lastSeen: { name: string; day: string } | null
  /** The last time anyone met with them, one on one or at a Lifeline. */
  lastMet: Met | null
  /** The last time someone met with just them. A Lifeline every week would hide that it's been a while. */
  lastOneOnOne: Met | null
  /** The last time a leader talked with just them, or wrote to them. */
  talked: Talked | null
  /** The last time they were at a Bible study. `at` says where: "Concepcion Lifeline", "One on one", or an event's name. */
  study: { day: string; at: string } | null
  /** What there was in each of the last twelve weeks. See lib/keeping-up.ts. */
  weeks: number[]
  /** Lessons they've been through, by id. */
  covered: string[]
  milestones: Record<MilestoneKey, boolean>
  /** Names they typed on their profile, to be connected to real people. */
  wrote: { discipler: string | null; disciples: string | null; prospects: string | null; lifelineLeader: string | null }
}

export interface DisciplesResponse {
  /** False until the discipleship and Bible study update is applied. */
  enabled: boolean
  today: string
  /** Whoever was put on file last comes first. */
  people: DisciplePerson[]
  links: DiscipleLink[]
  lifelines: LifelineWithMeetings[]
  /** Published lessons, in the library's order. */
  studies: StudyBrief[]
  thisWeekId: string | null
}

/** A meeting with names beside the ids. */
export interface MetInWords extends Met {
  /** Which Lifeline. Null for one on one. */
  lifeline: string | null
  /** Who led it. */
  leader: string | null
  study: Pick<StudyBrief, "slug" | "title"> | null
  /** 'John 15:1-8' */
  what: string | null
}

/** On one person's page. */
export interface PersonDiscipling {
  discipler: { memberId: string; name: string } | null
  /** Who hopes to disciple them. They aren't told. */
  hopedBy: { memberId: string; name: string }[]
  disciples: { memberId: string; name: string }[]
  /** Who they hope to disciple. */
  hopesFor: { memberId: string; name: string }[]
  lifelines: { id: string; name: string; role: LifelineRole; active: boolean }[]
  /** Newest first. */
  met: MetInWords[]
}

export interface LifelineToday {
  id: string
  name: string
  startTime: string | null
  place: string | null
  study: StudyBrief | null
  /** Chosen for this Lifeline, and not the same as everyone else's this week. */
  ownStudy: boolean
  /** Today's meeting, once somebody has recorded it. */
  met: Met | null
}

/** What someone sees of all this on their own page, behind their PIN. First names, and only of people they walk with. */
export interface MyCircle {
  /** 'Hannah P.' */
  discipler: string | null
  /** The one that meets soonest first. */
  lifelines: MyLifeline[]
  /** The people they disciple. */
  disciples: MyDisciple[]
  thisWeek: StudyBrief | null
}

/** 'Kyla E.' and an id for whoever leads the Lifeline. 'Kyla' and no id for everyone else in it. */
export interface InMyLifeline {
  memberId: string | null
  name: string
}

export interface MyLifeline {
  id: string
  name: string
  day: number | null
  startTime: string | null
  place: string | null
  /** They lead or help lead it, so they can record a meeting. */
  leads: boolean
  /** Whoever else leads it or helps lead it. */
  leaders: InMyLifeline[]
  /** Everyone else. */
  people: InMyLifeline[]
  study: StudyBrief | null
  lastMet: { day: string; what: string | null } | null
  /** That same time, for whoever leads it to put right. Null for everyone else. */
  onFile: MyMeeting | null
}

export interface MyDisciple {
  memberId: string
  name: string
  minor: boolean
  /** The last time they noted that the two of them talked. */
  talked: { id: string; day: string } | null
  /** One on one. What they did at a Lifeline is that Lifeline's. */
  lastMet: { day: string; what: string | null } | null
  onFile: MyMeeting | null
  next: StudyBrief | null
}

/** A time they met, for whoever may put it right. */
export interface MyMeeting {
  id: string
  day: string
  /** The lesson they read, if it was one. */
  studyId: string | null
  title: string | null
  /** 'John 15:1-8' */
  what: string | null
  /** Who was there: 'You', then the others. */
  people: { memberId: string; name: string }[]
  /** 'You' or 'Paolo M.' Null when they're no longer on file. */
  recordedBy: string | null
}
