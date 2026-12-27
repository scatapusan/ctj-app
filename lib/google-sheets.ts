import { spreadsheet, type Tab } from "@/lib/google-api"
import { ageOn, clockTime, manilaDay } from "@/lib/manila"
import { fullName, type Walk } from "@/lib/sheet-walks"
import type { Member } from "./types"

const sheet = () => spreadsheet(process.env.GOOGLE_SHEET_ID!)

/**
 * Whether there is a sheet to write to. A deployment with no Google settings (a
 * preview, the local demo) would otherwise spend seconds per check-in looking
 * for credentials that aren't there.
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

/** Who they walk with comes from the app once they're connected. Until then, it's what they typed. */
function memberToRow(m: Member, walk?: Walk): string[] {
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
    walk?.discipler || m.discipler_name || "",
    walk?.disciples || m.disciples || "",
    // Always empty. Leaders share this sheet, and nobody is told that someone hopes to disciple them.
    "",
    walk?.lifelineLeaders || m.lifeline_leader || "",
    walk?.lifelineCoLeaders || m.lifeline_co_leaders || "",
    walk?.lifelineMembers || m.lifeline_members || "",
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

/** To the minute, as it's in the sheet. */
export const sameLine = (one: string, other: string) => attendanceToRow("", "", "", one)[3] === attendanceToRow("", "", "", other)[3]

export function attendanceToRow(
  memberName: string,
  email: string,
  eventName: string,
  checkedInAt: string
): string[] {
  // Manila time. The server runs in UTC, where a 3:00 PM fellowship is at 7:00 AM.
  const d = new Date(checkedInAt)
  const formatted = isNaN(d.getTime()) ? checkedInAt : `${formatDate(manilaDay(d))} ${clockTime(d)}`
  return [memberName, email, eventName, formatted]
}

// --- Sheet operations ---

/** The two tabs that are the app's, and the column in each with the email people are found by. */
const EMAIL_COLUMN = { Members: "C", Attendance: "B" }
type AppTab = keyof typeof EMAIL_COLUMN

const appTabs = async () =>
  (await sheet().tabs()).filter((tab): tab is Tab & { title: AppTab } => tab.title in EMAIL_COLUMN)

const tidy = (email = "") => email.trim().toLowerCase()

/** The emails in a tab, one for each row. The first is the heading. */
async function emailsIn(tab: AppTab): Promise<string[]> {
  const column = EMAIL_COLUMN[tab]
  return (await sheet().read(`'${tab}'!${column}:${column}`)).map(([email]) => tidy(email))
}

async function ensureTab(title: AppTab, headers: string[]) {
  if ((await appTabs()).some((tab) => tab.title === title)) return
  await sheet().change([{ addSheet: { properties: { title } } }])
  await sheet().write(`'${title}'!A1`, [headers])
}

/** Update people's rows in the Members tab, or add them. However many there are, it's one question and one answer. */
export async function syncMembersToSheet(members: Member[], walkOf?: (memberId: string) => Walk) {
  await ensureTab("Members", MEMBERS_HEADERS)
  const emails = await emailsIn("Members")
  const rows = members.map((member) => ({ at: emails.indexOf(tidy(member.email)), values: [memberToRow(member, walkOf?.(member.id))] }))
  // Row 0 is the headings, and sheets count from 1.
  const known = rows.filter(({ at }) => at > 0).map(({ at, values }) => ({ range: `'Members'!A${at + 1}`, values }))
  const added = rows.filter(({ at }) => at <= 0).flatMap(({ values }) => values)
  if (known.length > 0) await sheet().writeAll(known)
  if (added.length > 0) await sheet().append("'Members'!A:AE", added)
}

/**
 * The same for one person, and for the `others` whose rows have their name in them.
 *
 * `emailBefore` is the one they were filed under, when it has just been
 * corrected. It changes in both tabs first. Otherwise they'd be in Members
 * twice, and their check-ins would be under an address nobody has.
 */
export async function syncMemberToSheet(member: Member, emailBefore = member.email, others: Member[] = [], walkOf?: (memberId: string) => Walk) {
  if (tidy(emailBefore) !== tidy(member.email)) {
    await ensureTab("Members", MEMBERS_HEADERS)
    const correct = { find: emailBefore, replacement: member.email, matchEntireCell: true }
    await sheet().change((await appTabs()).map(({ id }) => ({ findReplace: { ...correct, sheetId: id } })))
  }
  await syncMembersToSheet([member, ...others], walkOf)
}

/** Add one line to the Attendance tab. */
export async function syncAttendanceToSheet(memberName: string, email: string, eventName: string, checkedInAt: string) {
  await ensureTab("Attendance", ATTENDANCE_HEADERS)
  await sheet().append("'Attendance'!A:D", [attendanceToRow(memberName, email, eventName, checkedInAt)])
}

/** Taking a line out moves the ones below it up. So the next one is only looked for once this one has gone, or Google hasn't answered for this long. */
let turn: Promise<unknown> = Promise.resolve()
const A_TURN_MS = 10_000

/**
 * Take a line out of the Attendance tab again. Last month's fellowship can have
 * the same name, so it goes by the time as well. `isBack` is asked at the last
 * moment: somebody who was tapped in again within the same minute has a line
 * that looks just like it, and keeps one. When it's there twice, both go or the
 * second one does.
 */
export function removeAttendanceFromSheet(email: string, eventName: string, checkedInAt: string, isBack: () => Promise<boolean>): Promise<void> {
  const line = attendanceToRow("", email, eventName, checkedInAt)
  const mine = turn.then(async () => {
    const tab = (await appTabs()).find(({ title }) => title === "Attendance")
    if (!tab) return
    const rows = await sheet().read("'Attendance'!B:D")
    const theirs = rows.flatMap(([who, event, when], row) => (row > 0 && tidy(who) === tidy(line[1]) && event === line[2] && when === line[3] ? row : []))
    if (theirs.length === 0) return
    const tooMany = theirs.slice((await isBack()) ? 1 : 0)
    if (tooMany.length === 0) return
    // From the bottom up, so that taking one out doesn't move the next.
    await sheet().change(tooMany.reverse().map((at) => ({ deleteDimension: { range: { sheetId: tab.id, dimension: "ROWS", startIndex: at, endIndex: at + 1 } } })))
  })
  turn = Promise.race([mine.catch(() => {}), new Promise((resolve) => setTimeout(resolve, A_TURN_MS).unref?.())])
  return mine
}

/**
 * Take someone out of both tabs. Their rows go, rather than being emptied, so
 * that whatever a leader typed beside them or pinned to a cell goes too.
 */
export async function removeFromSheet(email: string) {
  const requests: object[] = []
  for (const { id, title } of await appTabs()) {
    const emails = await emailsIn(title)
    // From the bottom up, so that taking one row out doesn't move the next.
    for (let row = emails.length - 1; row > 0; row--) {
      if (emails[row] !== tidy(email)) continue
      requests.push({ deleteDimension: { range: { sheetId: id, dimension: "ROWS", startIndex: row, endIndex: row + 1 } } })
    }
  }
  if (requests.length > 0) await sheet().change(requests)
}

/**
 * Replace a tab's contents, and leave nothing else in it. The rows come in a
 * new order, so a note left beside one would now be about somebody else.
 *
 * Writes first and clears the rest after. The other way round, a connection
 * that drops in between would leave the ministry with an empty sheet.
 */
async function replaceTab(title: AppTab, headers: string[], rows: string[][]) {
  await ensureTab(title, headers)
  await sheet().write(`'${title}'!A1`, [headers, ...rows])

  // Google refuses to clear past the edge, and the writing may just have moved it.
  const tab = (await appTabs()).find((one) => one.title === title)!
  const clear = (fields: string, from = {}) => ({ updateCells: { range: { sheetId: tab.id, ...from }, fields } })
  await sheet().change([
    // Google keeps a note that is pinned to a cell apart from what the cell says.
    clear("note"),
    ...(tab.rows > rows.length + 1 ? [clear("userEnteredValue", { startRowIndex: rows.length + 1 })] : []),
    ...(tab.columns > headers.length ? [clear("userEnteredValue", { startColumnIndex: headers.length })] : []),
  ])
}

/** Full export: rewrite both tabs from the database. */
export async function exportAllToSheet(
  members: Member[],
  attendanceRecords: { memberName: string; email: string; eventName: string; checkedInAt: string }[],
  walkOf?: (memberId: string) => Walk,
) {
  await replaceTab("Members", MEMBERS_HEADERS, members.map((member) => memberToRow(member, walkOf?.(member.id))))
  await replaceTab(
    "Attendance",
    ATTENDANCE_HEADERS,
    attendanceRecords.map((r) => attendanceToRow(r.memberName, r.email, r.eventName, r.checkedInAt)),
  )
  return { members: members.length, attendance: attendanceRecords.length }
}
