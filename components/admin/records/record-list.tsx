import { Chevron, PersonName } from "@/components/admin/person-line"
import {
  arrivalLabel,
  arrivedAt,
  signedUpAt,
  signUpLabel,
  timesOf,
  type AttendanceRecord,
} from "@/components/admin/records/record"
import { GroupTag, Tag } from "@/components/ui/tag"
import type { ConsoleEvent } from "@/lib/api-types"
import { categoryLabel } from "@/lib/types"
import { cn } from "@/lib/utils"

type Column = "name" | "category" | "status" | "signedUp" | "arrived" | "photo"

export interface Sort {
  by: Column
  down: boolean
}

function sortValue(record: AttendanceRecord, by: Column, event: ConsoleEvent): string | null {
  switch (by) {
    case "name":
      return record.member_name
    case "category":
      return categoryLabel(record.category, record.is_core) || null
    case "status":
      return record.status
    case "signedUp":
      return signedUpAt(timesOf(record), event.mode)
    case "arrived":
      return arrivedAt(timesOf(record), event.mode)
    case "photo":
      return record.has_baby_photo ? "yes" : null
  }
}

/** Blanks go last whichever way it is sorted, and people who tie are in order of name. */
export function sortRecords(records: AttendanceRecord[], { by, down }: Sort, event: ConsoleEvent): AttendanceRecord[] {
  return records
    .map((record) => ({ record, value: sortValue(record, by, event) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        if (a.value !== b.value) return a.value === null ? 1 : -1
      } else {
        const order = a.value.localeCompare(b.value)
        if (order !== 0) return down ? -order : order
      }
      return a.record.member_name.localeCompare(b.record.member_name)
    })
    .map(({ record }) => record)
}

/** Solid green or a dashed outline, so it reads without the colour too. */
export function StatusTag({ status, mode }: { status: AttendanceRecord["status"]; mode: ConsoleEvent["mode"] }) {
  if (status === "attended") return <Tag tone="present">Came</Tag>
  return <Tag tone="expected">{mode === "retreat" ? "Signed up" : "Coming"}</Tag>
}

interface RecordListProps {
  records: AttendanceRecord[]
  event: ConsoleEvent
  sort: Sort
  onSort: (sort: Sort) => void
  onOpen: (id: string) => void
}

/** The status is only worth a column while there's a difference to see. */
const mixed = (records: AttendanceRecord[], event: ConsoleEvent) =>
  event.mode === "retreat" || records.some((record) => record.status !== "attended")

/** The whole row opens the record, and that is all a row can do: nothing here changes anything. */
export function RecordList(props: RecordListProps) {
  return (
    <>
      <PhoneList {...props} />
      <DeskTable {...props} />
    </>
  )
}

function PhoneList({ records, event, onOpen }: RecordListProps) {
  const showStatus = mixed(records, event)
  return (
    <ul className="panel divide-y-2 divide-muted overflow-hidden md:hidden">
      {records.map((record) => {
        const arrived = arrivedAt(timesOf(record), event.mode)
        const signedUp = signedUpAt(timesOf(record), event.mode)
        return (
          <li key={record.id}>
            <button
              type="button"
              data-record={record.id}
              onClick={() => onOpen(record.id)}
              className="flex min-h-[68px] w-full items-center gap-3 px-3.5 py-2.5 text-left -outline-offset-4 hover:bg-secondary"
            >
              <span className="min-w-0 flex-1">
                <RecordName record={record} className="line-clamp-2 break-words text-[17px]" />
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <GroupTag group={record.category} core={record.is_core} />
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {arrived
                      ? `Arrived ${arrivalLabel(arrived, event.day)}`
                      : signedUp && record.status === "registered"
                        ? `${event.mode === "retreat" ? "Signed up" : "Said so"} ${signUpLabel(signedUp)}`
                        : ""}
                  </span>
                </span>
              </span>
              {showStatus && <StatusTag status={record.status} mode={event.mode} />}
              <Chevron className="text-muted-foreground" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function DeskTable({ records, event, sort, onSort, onOpen }: RecordListProps) {
  const retreat = event.mode === "retreat"
  const signUps = records.some((record) => signedUpAt(timesOf(record), event.mode))
  const showStatus = mixed(records, event)
  const columns: { by: Column; label: string }[] = [
    { by: "name", label: "Name" },
    ...(retreat ? [{ by: "category" as const, label: "Category" }] : []),
    ...(showStatus ? [{ by: "status" as const, label: "Status" }] : []),
    ...(signUps ? [{ by: "signedUp" as const, label: retreat ? "Signed up on" : "Said so on" }] : []),
    { by: "arrived", label: "Arrived at" },
    ...(retreat ? [{ by: "photo" as const, label: "Photo" }] : []),
  ]
  const notMarked = event.phase === "past" ? "Not marked" : "Not yet"

  return (
    <div className="panel hidden overflow-hidden md:block">
      <table className="w-full text-left">
        <caption className="sr-only">{event.name}. Choose a name to open the record.</caption>
        <thead className="border-b-2 border-foreground bg-secondary">
          <tr>
            {columns.map(({ by, label }) => {
              const on = sort.by === by
              return (
                <th
                  key={by}
                  scope="col"
                  aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}
                  className="p-0 first:pl-2 last:pr-2"
                >
                  <button
                    type="button"
                    onClick={() => onSort({ by, down: on && !sort.down })}
                    className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[15px] font-extrabold -outline-offset-2 hover:underline"
                  >
                    {label}
                    <svg
                      viewBox="0 0 10 10"
                      aria-hidden="true"
                      className={cn("size-2.5", !on && "invisible", sort.down && "rotate-180")}
                    >
                      <path d="M5 1.5L9 8H1z" fill="currentColor" />
                    </svg>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-muted">
          {records.map((record) => {
            const arrived = arrivedAt(timesOf(record), event.mode)
            const signedUp = signedUpAt(timesOf(record), event.mode)
            return (
              // The name is the button. A click anywhere else on the row reaches the same place.
              <tr key={record.id} onClick={() => onOpen(record.id)} className="cursor-pointer hover:bg-secondary">
                <th scope="row" className="py-1 pl-2 font-normal">
                  <button
                    type="button"
                    data-record={record.id}
                    className="min-h-11 break-words rounded-md px-2.5 text-left font-extrabold leading-tight -outline-offset-2"
                  >
                    <RecordName record={record} />
                  </button>
                </th>
                {retreat && (
                  <td className="px-2.5">
                    <GroupTag group={record.category} core={record.is_core} />
                  </td>
                )}
                {showStatus && (
                  <td className="px-2.5">
                    <StatusTag status={record.status} mode={event.mode} />
                  </td>
                )}
                {signUps && <td className="whitespace-nowrap px-2.5 tabular-nums">{signedUp && signUpLabel(signedUp)}</td>}
                <td className="whitespace-nowrap px-2.5 tabular-nums">
                  {arrived ? (
                    arrivalLabel(arrived, event.day)
                  ) : (
                    <span className="text-muted-foreground">{record.status === "attended" ? "No time saved" : notMarked}</span>
                  )}
                </td>
                {retreat && (
                  <td className="px-2.5 pr-4">
                    {record.has_baby_photo ? "Yes" : <span className="text-muted-foreground">No</span>}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** One name on file here, so it all goes in as the first. */
const RecordName = ({ record, className }: { record: AttendanceRecord; className?: string }) => (
  <PersonName person={{ firstName: record.member_name, lastName: "", nickname: record.nickname }} className={className} />
)
