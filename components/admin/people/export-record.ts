import { FIELDS, groupLabel, valueOf } from "@/components/admin/people/fields"
import type { PersonDetail } from "@/lib/api-types"
import { SEMINARS } from "@/lib/insights"
import { fullDay, isDay, manilaDay, momentLabel } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
import { fold } from "@/lib/search"

/**
 * One cell. Spreadsheets run anything that starts with = + - or @ as a formula,
 * and a name on a public form can be anything, so those get a quote in front.
 */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

/**
 * Everything this page has about one person, as a spreadsheet. Made only from
 * the record it is given, which never has the PIN in it.
 */
export function recordAsCsv(detail: PersonDetail, today: string = manilaDay()): string {
  const { member, minor, attendance, followUps, signUpGuardian } = detail
  const yesNo = (done: boolean) => (done ? "Recorded" : "No record yet")
  const came = attendance.filter((entry) => entry.state === "attended")
  const signedUp = attendance.filter((entry) => entry.state === "registered")

  const rows: [string, string, string][] = [
    ["Section", "Detail", "Value"],
    ...FIELDS.map((field): [string, string, string] => {
      const value = valueOf(member, field.key)
      return [groupLabel(field.group, minor), field.label, field.kind === "phone" ? formatMobile(value) : isDay(value) ? fullDay(value) : value]
    }),
    ...(signUpGuardian
      ? [[groupLabel("emergency", minor), "From a retreat sign-up", [signUpGuardian.name, formatMobile(signUpGuardian.number)].filter(Boolean).join(", ")] as [string, string, string]]
      : []),
    ["Church", "Invited by", member.invited_by ?? ""],
    ["Church", "On file as", member.is_guest ? "Guest" : "Member"],
    ["Church", "Leader access", [member.is_youth_ya_core && "Core", member.is_admin && "Admin"].filter(Boolean).join(", ")],
    ...SEMINARS.map(({ key, label }): [string, string, string] => ["Seminars", label, yesNo(member[key])]),
    ["Seminars", "Baptized in water", yesNo(member.baptized_in_water)],
    ...came.map((entry): [string, string, string] => ["Came to", entry.eventName, fullDay(entry.day)]),
    ...signedUp.map((entry): [string, string, string] => ["Signed up, not marked as here", entry.eventName, fullDay(entry.day)]),
    ...followUps.map((entry): [string, string, string] => ["Follow-ups", `${entry.by}: ${entry.action.replace("_", " ")}`, momentLabel(entry.at)]),
    ["This file", "Profile photo", member.photo_path || member.photo_url ? "On file, not included here" : "None on file"],
    ["This file", "Privacy notice accepted", member.privacy_consent_at ? fullDay(manilaDay(member.privacy_consent_at)) : "No record"],
    ["This file", "Added on", fullDay(manilaDay(member.created_at))],
    ["This file", "Exported on", fullDay(today)],
    ["This file", "Not included", "Photos, and the answers given on a retreat sign-up. Those are with the event."],
  ]
  return rows.map((row) => row.map(cell).join(",")).join("\r\n")
}

export function saveRecord(detail: PersonDetail) {
  const { first_name, last_name } = detail.member
  // The mark at the start is what makes Excel read ñ correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff", recordAsCsv(detail)], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `${fold(`${first_name} ${last_name}`).replace(/ /g, "-") || "record"}-${manilaDay()}.csv`
  link.click()
  // Some phones are still reading it when click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
