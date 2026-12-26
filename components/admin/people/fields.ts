import type { PersonDetail } from "@/lib/api-types"

/** A saved change, ready to put on screen. */
export type MemberPatch = Partial<PersonDetail["member"]>

export type FieldGroup = "about" | "contact" | "emergency" | "church" | "more"

/** The details that are text. Seminars, access and photos have their own places. */
export type DetailKey =
  | "first_name" | "middle_name" | "last_name" | "nickname" | "birthdate"
  | "contact_number" | "email" | "facebook_link" | "address"
  | "emergency_contact_name" | "emergency_contact_number"
  | "discipler_name" | "lifeline_leader" | "ministry_involvements" | "lifeline_co_leaders" | "lifeline_members"
  | "disciples" | "prospect_disciples" | "date_joined_ctjcc" | "spiritual_birthday"
  | "gender" | "occupation" | "father_name" | "mother_name" | "marital_status" | "spouse_name" | "children_names"

export interface DetailField {
  key: DetailKey
  label: string
  group: FieldGroup
  /** Who may change it. The server has the same list and the last word. */
  edit: "core" | "admin" | "nobody"
  kind?: "phone" | "email" | "long" | "birthday" | "gender" | "facebook" | "date"
  required?: boolean
  hint?: string
}

export const GROUPS: { key: FieldGroup; label: string }[] = [
  { key: "about", label: "Name and birthday" },
  { key: "contact", label: "Contact" },
  { key: "emergency", label: "Emergency" },
  { key: "church", label: "Church" },
  { key: "more", label: "More" },
]

export const FIELDS: DetailField[] = [
  { key: "first_name", label: "First name", group: "about", edit: "admin", required: true },
  { key: "middle_name", label: "Middle name", group: "about", edit: "admin" },
  { key: "last_name", label: "Last name", group: "about", edit: "admin", required: true },
  { key: "nickname", label: "Nickname", group: "about", edit: "core", hint: "What people call them. It's how they show on every list." },
  { key: "birthdate", label: "Birthday", group: "about", edit: "core", kind: "birthday" },

  { key: "contact_number", label: "Cellphone number", group: "contact", edit: "core", kind: "phone" },
  { key: "email", label: "Email", group: "contact", edit: "admin", kind: "email", required: true, hint: "They check in with this, and a leader signs in with it. Ask how it's spelled." },
  { key: "facebook_link", label: "Facebook", group: "contact", edit: "core", kind: "facebook" },
  { key: "address", label: "Address", group: "contact", edit: "core", kind: "long" },

  { key: "emergency_contact_name", label: "Name", group: "emergency", edit: "core" },
  { key: "emergency_contact_number", label: "Cellphone number", group: "emergency", edit: "core", kind: "phone" },

  { key: "discipler_name", label: "Discipler", group: "church", edit: "core" },
  { key: "lifeline_leader", label: "Lifeline leader", group: "church", edit: "core" },
  { key: "ministry_involvements", label: "Ministry", group: "church", edit: "core" },
  { key: "lifeline_co_leaders", label: "Lifeline co-leaders", group: "church", edit: "admin" },
  { key: "lifeline_members", label: "Lifeline members", group: "church", edit: "admin", kind: "long" },
  { key: "disciples", label: "Disciples", group: "church", edit: "admin", kind: "long" },
  { key: "prospect_disciples", label: "Prospect disciples", group: "church", edit: "admin", kind: "long" },
  { key: "date_joined_ctjcc", label: "Joined CTJCC", group: "church", edit: "admin", kind: "date", hint: "A year is enough, like 2019." },
  { key: "spiritual_birthday", label: "Spiritual birthday", group: "church", edit: "admin", kind: "date" },

  { key: "gender", label: "Gender", group: "more", edit: "admin", kind: "gender" },
  { key: "occupation", label: "Occupation", group: "more", edit: "admin" },
  { key: "father_name", label: "Father", group: "more", edit: "admin" },
  { key: "mother_name", label: "Mother", group: "more", edit: "admin" },
  { key: "marital_status", label: "Marital status", group: "more", edit: "nobody" },
  { key: "spouse_name", label: "Husband or wife", group: "more", edit: "nobody" },
  { key: "children_names", label: "Children", group: "more", edit: "nobody" },
]

/** Names typed before people could be connected for real. Now the page has its own part for that. */
const ABOUT_DISCIPLESHIP: DetailKey[] = ["discipler_name", "lifeline_leader", "lifeline_co_leaders", "lifeline_members", "disciples", "prospect_disciples"]
export const isAboutDiscipleship = ({ key }: DetailField) => ABOUT_DISCIPLESHIP.includes(key)

export const fieldsIn = (group: FieldGroup) => FIELDS.filter((field) => field.group === group)

export const canEdit = (field: DetailField, isAdmin: boolean) => field.edit === "core" || (field.edit === "admin" && isAdmin)

/** A guest gets an email by being made a member, which is its own step. */
export const fieldsFor = (member: PersonDetail["member"], fields: DetailField[]) =>
  member.is_guest ? fields.filter(({ key }) => key !== "email") : fields

/** For someone we treat as a minor, the emergency contact is the parent or guardian. */
export const groupLabel = (group: FieldGroup, minor: boolean) =>
  group === "emergency" ? (minor ? "Parent or guardian" : "Emergency contact") : GROUPS.find(({ key }) => key === group)!.label

/** What is on file, or '' when nothing is. A guest's email is one the app made up. */
export function valueOf(member: PersonDetail["member"], key: DetailKey): string {
  if (key === "email" && member.is_guest) return ""
  return (member[key] ?? "").trim()
}

/** Only links that really go to Facebook or Messenger. Anything else stays text. */
export function facebookUrl(text: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    const host = url.hostname.replace(/^(www|m|web|mbasic)\./, "")
    if (!["facebook.com", "fb.com", "messenger.com", "m.me"].includes(host)) return null
    return `https://${url.host}${url.pathname}${url.search}`
  } catch {
    return null
  }
}
