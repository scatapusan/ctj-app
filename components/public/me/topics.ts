import type { MyCircle } from "@/lib/api-types"
import { SEMINARS } from "@/lib/insights"
import type { Member } from "@/lib/types"

/** What a person can change about themselves. The server keeps the same list. */
export type FieldKey =
  | "first_name"
  | "middle_name"
  | "last_name"
  | "nickname"
  | "gender"
  | "birthdate"
  | "occupation"
  | "contact_number"
  | "facebook_link"
  | "address"
  | "emergency_contact_name"
  | "emergency_contact_number"
  | "father_name"
  | "mother_name"
  | "discipler_name"
  | "disciples"
  | "prospect_disciples"
  | "lifeline_leader"
  | "lifeline_co_leaders"
  | "lifeline_members"
  | "ministry_involvements"

export interface TopicField {
  key: FieldKey
  label: string
  kind?: "birthday" | "gender" | "mobile" | "long"
  required?: boolean
  placeholder?: string
  autoComplete?: string
  maxLength?: number
  /** Long enough to need the whole width of the card. */
  wide?: boolean
  /** What it's for, under the box. */
  hint?: string
  /** A name that a leader still has to connect to a real person. */
  toConnect?: boolean
}

export type TopicKey = "me" | "contact" | "emergency" | "family" | "discipleship"

export interface Topic {
  key: TopicKey
  title: string
  /** What goes here, for a card with nothing on it yet. */
  whenEmpty?: string
  fields: TopicField[]
}

export const TOPICS: Topic[] = [
  {
    key: "me",
    title: "About me",
    fields: [
      { key: "first_name", label: "First name", required: true, autoComplete: "given-name", maxLength: 80 },
      { key: "middle_name", label: "Middle name", autoComplete: "additional-name", maxLength: 80 },
      { key: "last_name", label: "Last name", required: true, autoComplete: "family-name", maxLength: 80 },
      { key: "nickname", label: "Nickname", autoComplete: "nickname", maxLength: 60 },
      { key: "birthdate", label: "Birthday", kind: "birthday" },
      { key: "gender", label: "Gender", kind: "gender" },
      { key: "occupation", label: "Occupation", placeholder: "Student, nurse, designer", maxLength: 120 },
    ],
  },
  {
    key: "contact",
    title: "Contact",
    whenEmpty: "Your cellphone number, Facebook and address.",
    fields: [
      { key: "contact_number", label: "Cellphone number", kind: "mobile", autoComplete: "tel" },
      { key: "facebook_link", label: "Facebook", wide: true, placeholder: "Your link, or your name there", maxLength: 300 },
      { key: "address", label: "Address", wide: true, placeholder: "Street, barangay, city", autoComplete: "street-address", maxLength: 300 },
    ],
  },
  {
    key: "emergency",
    title: "In an emergency",
    whenEmpty: "Who we should call, and their number.",
    fields: [
      { key: "emergency_contact_name", label: "Who to call", maxLength: 120 },
      { key: "emergency_contact_number", label: "Their number", kind: "mobile" },
    ],
  },
  {
    key: "family",
    title: "Family",
    whenEmpty: "Your parents' names.",
    fields: [
      { key: "father_name", label: "Father", maxLength: 120 },
      { key: "mother_name", label: "Mother", maxLength: 120 },
    ],
  },
  {
    key: "discipleship",
    title: "Discipleship",
    whenEmpty: "Your discipler, your Lifeline and your ministry.",
    fields: [
      { key: "discipler_name", label: "Discipler", maxLength: 120 },
      { key: "lifeline_leader", label: "Lifeline leader", maxLength: 120 },
      { key: "ministry_involvements", label: "Ministry", wide: true, placeholder: "Worship Team, Tech, Ushering", maxLength: 500 },
      { key: "disciples", label: "Disciples", kind: "long", wide: true, placeholder: "One name on each line", maxLength: 1000 },
      { key: "prospect_disciples", label: "Hoping to disciple", kind: "long", wide: true, hint: "Only you and the leaders see this.", maxLength: 1000 },
      { key: "lifeline_co_leaders", label: "Lifeline co-leaders", wide: true, maxLength: 300 },
      { key: "lifeline_members", label: "Lifeline members", kind: "long", wide: true, maxLength: 1000 },
    ],
  },
]

/**
 * Names a leader turns into real connections, and when that's been done. Then
 * they're in the circle, higher up the page, and the box goes.
 */
const TO_CONNECT: Partial<Record<FieldKey, { ask?: string; hint: string; done: (circle: MyCircle) => boolean }>> = {
  discipler_name: { ask: "Who disciples you?", hint: "Write their name. A leader will connect you.", done: (circle) => circle.discipler !== null },
  lifeline_leader: { ask: "Who leads your Lifeline?", hint: "Write their name. A leader will connect you.", done: (circle) => circle.lifelines.length > 0 },
  disciples: { hint: "Write their names. A leader will connect you.", done: (circle) => circle.disciples.length > 0 },
  lifeline_co_leaders: { hint: "If you lead a Lifeline: who helps you?", done: (circle) => circle.lifelines.length > 0 },
  lifeline_members: { hint: "If you lead a Lifeline: who is in it?", done: (circle) => circle.lifelines.length > 0 },
}

/** The topics as one person sees them. Before the update has run nobody can be connected, so nothing is said about it. */
export function topicsFor(circle: MyCircle | null): Topic[] {
  if (!circle) return TOPICS
  return TOPICS.map((topic) => {
    const fields = topic.fields
      .filter(({ key }) => !TO_CONNECT[key]?.done(circle))
      .map((field) => (TO_CONNECT[field.key] ? { ...field, hint: TO_CONNECT[field.key]!.hint, toConnect: true } : field))
    return { ...topic, fields, whenEmpty: topic.key === "discipleship" ? namesFor(fields) : topic.whenEmpty }
  })
}

/** Asks only for what there's still a box for. */
function namesFor(fields: TopicField[]): string {
  const asks = fields.flatMap(({ key }) => TO_CONNECT[key]?.ask ?? [])
  if (asks.length === 0) return "Your ministry, and who you hope to disciple."
  return `${asks.join(" ")} Write their ${asks.length > 1 ? "names" : "name"}. A leader will connect you.`
}

export const seminarSteps = (member: Member) => SEMINARS.map(({ key, label }) => ({ label, done: member[key] === true }))
