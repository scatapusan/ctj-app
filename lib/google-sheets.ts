import { spreadsheet } from "@/lib/google-api"
import { ageOn, clockTime, manilaDay } from "@/lib/manila"
import type { Member } from "./types"

const sheet = () => spreadsheet(process.env.GOOGLE_SHEET_ID!)

/**
 * Whether there is a sheet to write to. Without this check a deployment with no
 * Google settings (a preview, the local demo) spent seconds per check-in
 * looking for credentials that aren't there.
 */
export function isSheetsConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_SHEET_ID && process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY,
  )
}

// --- Column mapping ---

export const MEMBERS_HEADERS = [
  "Full Name", "Nickname", "Email", "Birthdate", "Age", "Gender", "Occupation",
  "Address", "Contact #", "Facebook Link", "Discipler / Mentor", "Disciple/s",
  "Prospect Disciples", "Lifeline Leader/s", "Lifeline Co-Leaders",
  "Lifeline Members", "Ministry", "Youth/YA Core", "REACH Seminar",
  "Fresh Start", "Freedom Day", "Grand Day", "Baptized in Water",
  "Father's Name", "Mother's Name", "Emergency Contact", "Emergency #",
  "Date Joined CTJCC", "Spiritual Birthday", "Member Group", "Guest",
]

export const ATTENDANCE_HEADERS = ["Full Name", "Email", "Event", "Checked In At"]

function computeAge(birthdate: string | null): string {
  const age = ageOn(birthdate)
  return age === null ? "" : String(age)
}

/** M/D/YYYY. Reads a plain date as the day it says, never shifted by a time zone. */
function formatDate(dateStr: string | null): string {
  if (!dateStr) return ""
  const plain = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (plain) return `${Number(plain[2])}/${Number(plain[3])}/${plain[1]}`
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return ""
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`
}

function boolToStatus(val: boolean): string {
  return val ? "Done" : "Not Yet"
}

function boolToYesNo(val: boolean): string {
  return val ? "Yes" : "No"
}

function fullName(m: Member): string {
  const middle = m.middle_name ? ` ${m.middle_name.charAt(0)}.` : ""
  return `${m.first_name}${middle} ${m.last_name}`
}

export function memberToRow(m: Member): string[] {
  return [
    fullName(m),
    m.nickname || "",
    m.email,
    formatDate(m.birthdate),
    computeAge(m.birthdate),
    m.gender || "",
    m.occupation || "",
    m.address || "",
    m.contact_number || "",
    m.facebook_link || "",
    m.discipler_name || "",
    m.disciples || "",
    m.prospect_disciples || "",
    m.lifeline_leader || "",
    m.lifeline_co_leaders || "",
    m.lifeline_members || "",
    m.ministry_involvements || "",
    boolToYesNo(m.is_youth_ya_core),
    boolToStatus(m.completed_reach),
    boolToStatus(m.completed_fresh_start),
    boolToStatus(m.completed_freedom_day),
    boolToStatus(m.completed_grand_day),
    boolToYesNo(m.baptized_in_water),
    m.father_name || "",
    m.mother_name || "",
    m.emergency_contact_name || "",
    m.emergency_contact_number || "",
    m.date_joined_ctjcc ? formatDate(m.date_joined_ctjcc) : "",
    m.spiritual_birthday ? formatDate(m.spiritual_birthday) : "",
    m.member_group || "",
    m.is_guest ? "Yes" : "No",
  ]
}

export function attendanceToRow(
  memberName: string,
  email: string,
  eventName: string,
  checkedInAt: string
): string[] {
  // Manila time. This runs on a server in UTC, and used to write every check-in
  // eight hours early: a 3:00 PM fellowship showed up in the sheet as 7:00 AM.
  const d = new Date(checkedInAt)
  const formatted = isNaN(d.getTime()) ? checkedInAt : `${formatDate(manilaDay(d))} ${clockTime(d)}`
  return [memberName, email, eventName, formatted]
}

// --- Sheet operations ---

async function ensureTab(tab: string, headers: string[]) {
  if ((await sheet().tabNames()).includes(tab)) return
  await sheet().addTab(tab)
  await sheet().write(`'${tab}'!A1`, [headers])
}

/** Upsert a member row: find them by email (column C), then update or append. */
export async function syncMemberToSheet(member: Member) {
  const tab = "Members"
  await ensureTab(tab, MEMBERS_HEADERS)

  const emails = await sheet().read(`'${tab}'!C:C`)
  const index = emails.findIndex((row) => row[0]?.toLowerCase().trim() === member.email.toLowerCase().trim())
  const row = memberToRow(member)
  // Row 0 is the headings, and sheets count from 1.
  if (index > 0) await sheet().write(`'${tab}'!A${index + 1}`, [row])
  else await sheet().append(`'${tab}'!A:AE`, [row])
}

/** Add one line to the Attendance tab. */
export async function syncAttendanceToSheet(memberName: string, email: string, eventName: string, checkedInAt: string) {
  const tab = "Attendance"
  await ensureTab(tab, ATTENDANCE_HEADERS)
  await sheet().append(`'${tab}'!A:D`, [attendanceToRow(memberName, email, eventName, checkedInAt)])
}

/**
 * Replace a tab's contents.
 *
 * Writes first and clears what's left over second. The other way round, a
 * dropped connection between the two calls left the ministry with an empty
 * sheet.
 */
async function replaceTab(tab: string, headers: string[], rows: string[][], lastColumn: string) {
  await ensureTab(tab, headers)
  await sheet().write(`'${tab}'!A1`, [headers, ...rows])
  await sheet().clear(`'${tab}'!A${rows.length + 2}:${lastColumn}`)
}

/** Full export: rewrite both tabs from the database. */
export async function exportAllToSheet(
  members: Member[],
  attendanceRecords: { memberName: string; email: string; eventName: string; checkedInAt: string }[]
) {
  await replaceTab("Members", MEMBERS_HEADERS, members.map(memberToRow), "AE")
  await replaceTab(
    "Attendance",
    ATTENDANCE_HEADERS,
    attendanceRecords.map((r) => attendanceToRow(r.memberName, r.email, r.eventName, r.checkedInAt)),
    "D",
  )
  return { members: members.length, attendance: attendanceRecords.length }
}
