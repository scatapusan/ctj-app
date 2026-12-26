import { arrivedAt, signedUpAt, statusWord, type Times } from "@/lib/attendance-times"
import { notAFormula } from "@/lib/csv"
import { ageOn, MANILA } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
import { categoryLabel, type RegistrationMode, type RetreatCategory } from "@/lib/types"

/**
 * CSV export of everyone on one event's list, including everything the retreat
 * form collects. Kept out of the route handler so the column set, the escaping
 * and the words are unit-testable without a Supabase client. It uses the words
 * of the Records screen, so a leader can hold the two side by side.
 *
 * PRIVACY: these rows carry minors' home addresses and phone numbers, plus
 * guardian contacts. The route that calls this is open to admin AND core — the
 * ministry widened it deliberately, because core leaders run the retreat
 * day-of — and sends no-store. See app/api/admin/attendance/export/route.ts,
 * whose header is the authority on that decision.
 */

export interface RetreatExportRow extends Times {
  firstName: string
  lastName: string
  nickname: string | null
  email: string
  category: RetreatCategory | null
  isCore: boolean
  birthdate: string | null
  address: string | null
  contactNumber: string | null
  guardianName: string | null
  guardianContact: string | null
  /** Bucket object path, e.g. 'baby-1786166356633-ej1nor96lw.jpeg'. Permanent. */
  babyPhotoFile: string | null
  /** Short-lived signed URL, or null when signing failed / there is no photo. */
  babyPhotoLink: string | null
}

export const RETREAT_EXPORT_HEADERS = [
  "Name",
  "Nickname",
  "Email",
  "Group",
  "Status",
  "Birthday",
  "Age",
  "Address",
  "Cellphone Number",
  "Parent or Guardian",
  "Parent or Guardian's Number",
  "Baby Photo File",
  "Baby Photo Link",
  "Signed Up At",
  "Arrived At",
] as const

/**
 * A mobile number spaced as '0917 123 4567'. Without the spaces a spreadsheet
 * reads it as a number and drops the first 0, and on retreat day a leader is
 * looking at a guardian's number that doesn't dial.
 */
function phoneCell(value: string | null): string | null {
  return value ? formatMobile(value) : value
}

/** One RFC 4180 cell: always quoted, inner quotes doubled, formulas defused. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""'
  const text = typeof value === "number" ? String(value) : value
  return `"${notAFormula(text).replace(/"/g, '""')}"`
}

/** 'yyyy-MM-dd HH:mm:ss' in Manila time, or '' for a null timestamp. */
export function formatExportTimestamp(iso: string | null | undefined): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (isNaN(date.getTime())) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MANILA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  // en-CA gives a 24-hour clock, but midnight can come back as '24' on some ICU
  // builds — normalise it so the string is always a valid timestamp.
  const hour = get("hour") === "24" ? "00" : get("hour")
  return `${get("year")}-${get("month")}-${get("day")} ${hour}:${get("minute")}:${get("second")}`
}

/**
 * Build the CSV body. "Age" is on the day of the event: that's the number that
 * decides who is a minor there.
 */
export function buildRetreatCsv(rows: RetreatExportRow[], event: { day: string; mode: RegistrationMode }): string {
  const header = RETREAT_EXPORT_HEADERS.map(csvCell).join(",")
  const body = rows.map((row) =>
    [
      csvCell(`${row.firstName} ${row.lastName}`.trim()),
      csvCell(row.nickname),
      csvCell(row.email),
      csvCell(categoryLabel(row.category, row.isCore)),
      csvCell(statusWord(row.status, event.mode)),
      csvCell(row.birthdate ? row.birthdate.slice(0, 10) : ""),
      csvCell(ageOn(row.birthdate, event.day)),
      csvCell(row.address),
      csvCell(phoneCell(row.contactNumber)),
      csvCell(row.guardianName),
      csvCell(phoneCell(row.guardianContact)),
      csvCell(row.babyPhotoFile),
      csvCell(row.babyPhotoLink),
      csvCell(formatExportTimestamp(signedUpAt(row, event.mode))),
      csvCell(formatExportTimestamp(arrivedAt(row, event.mode))),
    ].join(","),
  )
  // CRLF per RFC 4180 — Excel is the likeliest consumer here.
  return [header, ...body].join("\r\n")
}

/** Safe, descriptive download filename: no quotes, slashes or newlines. */
export function exportFilename(eventName: string | null | undefined, on: Date): string {
  const slug =
    (eventName ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "export"
  const stamp = formatExportTimestamp(on.toISOString()).slice(0, 10)
  return `attendance-${slug}-${stamp}.csv`
}
