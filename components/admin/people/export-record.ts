import { howTheyTalked } from "@/components/admin/disciples/last-times"
import { FIELDS, groupLabel, isAboutDiscipleship, valueOf } from "@/components/admin/people/fields"
import { whatHappened } from "@/components/admin/people/follow-up-words"
import type { PersonDetail, PersonDiscipling } from "@/lib/api-types"
import { notAFormula } from "@/lib/csv"
import { ROLES } from "@/lib/discipling-rules"
import { SEMINARS } from "@/lib/insights"
import { fullDay, isDay, manilaDay, momentLabel } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
import { saveFile } from "@/lib/save-file"
import { fold } from "@/lib/search"

const cell = (text: string) => `"${notAFormula(text).replace(/"/g, '""')}"`

type Row = [section: string, detail: string, value: string]

/** Who they walk with, and every time they met. */
function discipleshipRows({ discipler, disciples, hopesFor, lifelines, met }: PersonDiscipling): Row[] {
  const names = (people: { name: string }[]) => people.map(({ name }) => name).join(", ")
  return [
    ["Discipleship", "Discipler", discipler?.name ?? ""],
    ...lifelines.map(({ name, role, active }): Row => ["Discipleship", "Lifeline", [name, ROLES[role], !active && "closed"].filter(Boolean).join(", ")]),
    ["Discipleship", "Their disciples", names(disciples)],
    ["Discipleship", "People they hope to disciple", names(hopesFor)],
    ...met.map(({ day, lifeline, leader, what }): Row => [
      "Met",
      [lifeline ?? "One on one", leader && `led by ${leader}`, what && `read ${what}`].filter(Boolean).join(", "),
      fullDay(day),
    ]),
  ]
}

/**
 * Everything this page has about one person, as a spreadsheet. Made only from
 * the record it is given, which never has the PIN in it.
 *
 * One thing stays out: who hopes to disciple them. This is given to them or
 * their parents, and nobody is told that before they're asked. The file says so
 * for everyone, so it doesn't give anyone away.
 */
export function recordAsCsv(detail: PersonDetail, today: string = manilaDay()): string {
  const { member, minor, attendance, followUps, talks, signUpGuardian, discipling } = detail
  const yesNo = (done: boolean) => (done ? "Recorded" : "No record yet")
  const came = attendance.filter((entry) => entry.state === "attended")
  const signedUp = attendance.filter((entry) => entry.state === "registered")

  const rows: Row[] = [
    ["Section", "Detail", "Value"],
    ...FIELDS.map((field): Row => {
      const value = valueOf(member, field.key)
      const label = discipling && isAboutDiscipleship(field) ? `${field.label}, as they wrote it` : field.label
      return [groupLabel(field.group, minor), label, field.kind === "phone" ? formatMobile(value) : isDay(value) ? fullDay(value) : value]
    }),
    ...(signUpGuardian
      ? [[groupLabel("emergency", minor), "From a retreat sign-up", [signUpGuardian.name, formatMobile(signUpGuardian.number)].filter(Boolean).join(", ")] as Row]
      : []),
    ["Church", "Invited by", member.invited_by ?? ""],
    ["Church", "On file as", member.is_guest ? "Guest" : "Member"],
    ["Church", "Leader access", [member.is_youth_ya_core && "Core", member.is_admin && "Admin"].filter(Boolean).join(", ")],
    ...SEMINARS.map(({ key, label }): Row => ["Seminars", label, yesNo(member[key])]),
    ["Seminars", "Baptized in water", yesNo(member.baptized_in_water)],
    ...(discipling ? discipleshipRows(discipling) : []),
    // Those under Follow-ups come with the follow-ups.
    ...talks.filter(({ followUp }) => !followUp).map(({ day, how, by }): Row => ["Talked", howTheyTalked(how, by?.name ?? "a leader")!.replace(/^./, (letter) => letter.toUpperCase()), fullDay(day)]),
    ...came.map((entry): Row => ["Came to", entry.eventName, fullDay(entry.day)]),
    ...signedUp.map((entry): Row => ["Signed up, not marked as here", entry.eventName, fullDay(entry.day)]),
    ...followUps.map((entry): Row => ["Follow-ups", whatHappened(entry), momentLabel(entry.at)]),
    ["This file", "Profile photo", member.photo_path || member.photo_url ? "On file, not included here" : "None on file"],
    // People a leader typed in, or who came from the old app, have never been asked.
    ["This file", "Privacy notice accepted", member.privacy_consent_at ? fullDay(manilaDay(member.privacy_consent_at)) : "Not asked yet"],
    ["This file", "Added on", fullDay(manilaDay(member.created_at))],
    ["This file", "Exported on", fullDay(today)],
    ["This file", "Not included", `Photos, and the answers given on a retreat sign-up. Those are with the event.${discipling ? " And leaders' own lists of who they hope to disciple." : ""}`],
  ]
  return rows.map((row) => row.map(cell).join(",")).join("\r\n")
}

export function saveRecord(detail: PersonDetail) {
  const { first_name, last_name } = detail.member
  const name = `${fold(`${first_name} ${last_name}`).replace(/ /g, "-") || "record"}-${manilaDay()}.csv`
  // The mark at the start is what makes Excel read ñ correctly.
  return saveFile(new File(["\ufeff", recordAsCsv(detail)], name, { type: "text/csv;charset=utf-8" }))
}
