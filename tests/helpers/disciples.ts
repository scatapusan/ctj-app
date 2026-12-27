import type { DisciplePerson, DisciplesResponse, LifelineRole, LifelineWithMeetings, Met, StudyBrief } from "@/lib/api-types"

/** People, lessons and Lifelines for tests of the Disciples screens. Ids are first names, so what fails can be read. */

export const aPerson = (firstName: string, lastName: string, more: Partial<DisciplePerson> = {}): DisciplePerson => ({
  memberId: firstName.toLowerCase(),
  firstName,
  lastName,
  nickname: null,
  photoUrl: null,
  group: "ya",
  core: false,
  leader: more.core === true,
  minor: false,
  guest: false,
  lastSeen: null,
  lastMet: null,
  lastOneOnOne: null,
  talked: null,
  study: null,
  weeks: Array.from({ length: 12 }, () => 0),
  covered: [],
  milestones: { completed_reach: false, completed_fresh_start: false, completed_freedom_day: false, completed_grand_day: false, baptized_in_water: false },
  wrote: { discipler: null, disciples: null, prospects: null, lifelineLeader: null },
  ...more,
})

export const aStudy = (slug: string, series: string | null, passage: string): StudyBrief => ({
  id: slug, slug, title: slug.replace(/-/g, " ").replace(/^./, (letter) => letter.toUpperCase()), series, passage, bigIdea: null,
})

export const aMeeting = (id: string, day: string, people: string[], more: Partial<Met> = {}): Met => ({
  id, day, people, lifelineId: null, ledBy: "paolo", recordedBy: "paolo", studyId: null, passage: null, ...more,
})

export const aLifeline = (
  id: string,
  people: [string, LifelineRole][],
  more: Partial<LifelineWithMeetings> = {},
): LifelineWithMeetings => ({
  id,
  name: `${id[0].toUpperCase()}${id.slice(1)} Lifeline`,
  day: 5,
  startTime: "19:00:00",
  place: "Paolo's house",
  studyId: null,
  active: true,
  people: people.map(([memberId, role]) => ({ memberId, role })),
  met: [],
  earlier: false,
  read: {},
  ...more,
})

export const STUDIES = [
  aStudy("who-is-this-man", "First steps", "Mark 4:35-41"),
  aStudy("coming-home", "First steps", "Luke 15:11-24"),
  aStudy("the-way", "I am", "John 14:1-9"),
  aStudy("the-vine", "I am", "John 15:1-11"),
]

export const everything = (more: Partial<DisciplesResponse> = {}): DisciplesResponse => ({
  enabled: true, today: "2026-12-26", people: [], links: [], lifelines: [], studies: STUDIES, thisWeekId: "the-vine", ...more,
})
