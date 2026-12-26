/**
 * Which flow an event uses. 'checkin' = the ordinary one-step /attend flow.
 * 'retreat' = pre-registration via /retreat, attendance marked by staff.
 */
export type RegistrationMode = "checkin" | "retreat"

export interface Member {
  id: string
  email: string
  first_name: string
  middle_name: string | null
  last_name: string
  birthdate: string | null
  contact_number: string | null
  facebook_link: string | null
  address: string | null
  /**
   * As the API sends it, this is a link that works for an hour (or an address
   * on Bubble, for someone from the old app). Never send it back on save: use
   * `photo_path`.
   */
  photo_url: string | null
  /** The raw stored object path, supplied by read endpoints for round-tripping. */
  photo_path?: string | null
  discipler_name: string | null
  disciples: string | null
  prospect_disciples: string | null
  lifeline_leader: string | null
  lifeline_co_leaders: string | null
  lifeline_members: string | null
  ministry_involvements: string | null
  is_youth_ya_core: boolean
  completed_reach: boolean
  completed_fresh_start: boolean
  completed_freedom_day: boolean
  completed_grand_day: boolean
  is_admin: boolean
  // Church-compatible fields
  nickname: string | null
  gender: string | null
  marital_status: string | null
  spouse_name: string | null
  children_names: string | null
  father_name: string | null
  mother_name: string | null
  emergency_contact_name: string | null
  emergency_contact_number: string | null
  occupation: string | null
  date_joined_ctjcc: string | null
  spiritual_birthday: string | null
  baptized_in_water: boolean
  member_group: string | null
  is_guest: boolean
  privacy_consent_at: string | null
  created_at: string
  updated_at: string
}

export type AttendanceStatus = "registered" | "attended"

export type RetreatCategory = "youth" | "ya"

/**
 * What the registrant picks on the retreat form. 'core' is a registration
 * label, not an age bracket — when chosen, the stored `category` stays the
 * age bracket (derived from the birthday) and `is_core` records the choice.
 */
export type RetreatSelection = RetreatCategory | "core"

/** Single display value the ministry asked for: Core / Youth / YA. */
export function categoryLabel(
  category: RetreatCategory | null | undefined,
  isCore: boolean | null | undefined,
): string {
  if (isCore) return "Core"
  if (category === "youth") return "Youth"
  if (category === "ya") return "YA"
  return ""
}
