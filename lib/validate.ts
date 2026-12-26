import { isDay, manilaDay } from "@/lib/manila"
import { numberProblem } from "@/lib/mobile"

/**
 * Server-side checks on what people type. The forms already guide them; this
 * is for everything that doesn't come from the forms.
 */

export function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export const onlyUuids = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isUuid) : [])

/** Every free-text member field, with a limit far above any honest answer. */
const TEXT_FIELDS: Record<string, { label: string; max: number }> = {
  first_name: { label: "First name", max: 80 },
  middle_name: { label: "Middle name", max: 80 },
  last_name: { label: "Last name", max: 80 },
  nickname: { label: "Nickname", max: 60 },
  gender: { label: "Gender", max: 20 },
  contact_number: { label: "Cellphone number", max: 40 },
  facebook_link: { label: "Facebook", max: 300 },
  address: { label: "Address", max: 300 },
  occupation: { label: "Occupation", max: 120 },
  father_name: { label: "Father's name", max: 120 },
  mother_name: { label: "Mother's name", max: 120 },
  marital_status: { label: "Marital status", max: 40 },
  spouse_name: { label: "Spouse's name", max: 120 },
  children_names: { label: "Children's names", max: 300 },
  emergency_contact_name: { label: "Emergency contact", max: 120 },
  emergency_contact_number: { label: "Emergency number", max: 40 },
  discipler_name: { label: "Discipler", max: 120 },
  disciples: { label: "Disciples", max: 1000 },
  prospect_disciples: { label: "Prospect disciples", max: 1000 },
  lifeline_leader: { label: "Lifeline leader", max: 120 },
  lifeline_co_leaders: { label: "Lifeline co-leaders", max: 300 },
  lifeline_members: { label: "Lifeline members", max: 1000 },
  ministry_involvements: { label: "Ministry", max: 500 },
  date_joined_ctjcc: { label: "Date joined", max: 60 },
  spiritual_birthday: { label: "Spiritual birthday", max: 60 },
}

const BOOLEAN_FIELDS = new Set([
  "completed_reach",
  "completed_fresh_start",
  "completed_freedom_day",
  "completed_grand_day",
  "baptized_in_water",
])

const REQUIRED = new Set(["first_name", "last_name"])
const PHONES = new Set(["contact_number", "emergency_contact_number"])

/**
 * Keep only the allowed fields, tidied up: trimmed, blanks turned to null,
 * dates that exist. Returns the first problem in words a person can act on.
 * Photos and PINs have their own rules and are never handled here.
 */
export function cleanMemberInput(
  input: Record<string, unknown>,
  allowed: readonly string[],
): { values: Record<string, unknown>; problem: string | null } {
  const values: Record<string, unknown> = {}
  const fail = (problem: string) => ({ values, problem })

  for (const field of allowed) {
    const raw = input[field]
    if (raw === undefined) continue

    if (BOOLEAN_FIELDS.has(field)) {
      if (typeof raw === "boolean") values[field] = raw
      continue
    }

    if (field === "birthdate") {
      if (raw === null || raw === "") {
        values.birthdate = null
        continue
      }
      if (!isDay(raw) || raw > manilaDay() || raw < "1900-01-01") return fail("Please check the birthday.")
      values.birthdate = raw
      continue
    }

    const rule = TEXT_FIELDS[field]
    if (!rule) continue
    if (raw !== null && typeof raw !== "string") return fail(`${rule.label} doesn't look right.`)
    const text = (raw ?? "").trim()
    if (text.length > rule.max) return fail(`${rule.label} is too long. Please shorten it.`)
    if (!text && REQUIRED.has(field)) return fail("First and last name are required.")
    if (PHONES.has(field) && numberProblem(text)) {
      return fail(`${field === "contact_number" ? "Cellphone number" : "Emergency number"}: ${numberProblem(text)}`)
    }
    values[field] = text || null
  }

  return { values, problem: null }
}
