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
    whenEmpty: "Your discipler, lifeline and ministry.",
    fields: [
      { key: "discipler_name", label: "Discipler", maxLength: 120 },
      { key: "lifeline_leader", label: "Lifeline leader", maxLength: 120 },
      { key: "ministry_involvements", label: "Ministry", wide: true, placeholder: "Worship Team, Tech, Ushering", maxLength: 500 },
      { key: "disciples", label: "Disciples", kind: "long", wide: true, placeholder: "One name on each line", maxLength: 1000 },
      { key: "prospect_disciples", label: "Prospect disciples", kind: "long", wide: true, maxLength: 1000 },
      { key: "lifeline_co_leaders", label: "Lifeline co-leaders", wide: true, maxLength: 300 },
      { key: "lifeline_members", label: "Lifeline members", kind: "long", wide: true, maxLength: 1000 },
    ],
  },
]

export const seminarSteps = (member: Member) => SEMINARS.map(({ key, label }) => ({ label, done: member[key] === true }))
