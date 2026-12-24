"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useLeaderData } from "@/components/admin/console"
import { FilesSheet } from "@/components/admin/records/files-sheet"
import { filtersFor, matches, plural, summaryOf, type AttendanceRecord } from "@/components/admin/records/record"
import { RecordList, sortRecords, type Sort } from "@/components/admin/records/record-list"
import { RecordSheet } from "@/components/admin/records/record-sheet"
import { replaceInAddress, useOpened } from "@/components/admin/use-opened"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { SearchField } from "@/components/ui/search-field"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent } from "@/lib/api-types"
import { searchPeople } from "@/lib/search"

interface EventRecordsProps {
  event: ConsoleEvent
  filesOpen: boolean
  onFilesClose: () => void
  /** The record in the address belongs to another event: show that one. */
  onOtherEvent: (eventId: string) => void
  onCountsChanged: () => void
}

/** Everyone on one event's list. */
export function EventRecords({ event, filesOpen, onFilesClose, onOtherEvent, onCountsChanged }: EventRecordsProps) {
  const { data, error, reload, setData } = useLeaderData<{ records: AttendanceRecord[] }>(
    `/api/admin/attendance?eventId=${event.id}`,
  )
  const opened = useOpened("record")
  const wanted = useSearchParams().get("show")
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<Sort>({ by: "name", down: false })

  const records = data?.records
  const filters = useMemo(() => filtersFor(records ?? [], event), [records, event])
  const show = filters.find((filter) => filter.value === wanted)?.value ?? "all"

  const shown = useMemo(() => {
    const list = sortRecords((records ?? []).filter((record) => matches(record, show)), sort, event)
    const named = list.map((record) => ({ firstName: record.member_name, lastName: "", nickname: record.nickname, record }))
    return searchPeople(named, query).map((found) => found.record)
  }, [records, show, sort, event, query])

  const updateRecords = (change: (records: AttendanceRecord[]) => AttendanceRecord[]) =>
    setData((current) => current && { records: change(current.records) })

  useFocusOnReturn(opened.value)

  const at = shown.findIndex((record) => record.id === opened.value)

  return (
    <>
      {!records ? (
        error ? (
          <LoadError message={error} onRetry={reload} />
        ) : (
          <div className="space-y-5">
            <Skeleton className="h-7 w-4/5 max-w-sm" />
            <Loading label={`Loading the list for ${event.name}`} rows={6} />
          </div>
        )
      ) : records.length === 0 ? (
        <NobodyYet event={event} />
      ) : (
        <section aria-label={event.name} className="space-y-4">
          <Summary records={records} event={event} />
          <div className="space-y-2.5 lg:flex lg:items-center lg:gap-4 lg:space-y-0">
            <SearchField
              label="Find someone on this list"
              placeholder="Find a name"
              value={query}
              onValueChange={setQuery}
              className="lg:min-w-60 lg:flex-1"
            />
            {filters.length > 0 && (
              <FilterChips
                label="Show"
                value={show}
                onChange={(next) => replaceInAddress("show", next === "all" ? null : next)}
                options={filters}
                className="lg:mx-0 lg:px-0"
              />
            )}
          </div>
          <p aria-live="polite" className="sr-only">
            {query || show !== "all" ? `${plural(shown.length, "person", "people")} shown` : ""}
          </p>
          {shown.length > 0 ? (
            <RecordList records={shown} event={event} sort={sort} onSort={setSort} onOpen={opened.open} />
          ) : (
            <Empty
              title={query ? `Nobody called "${query.trim()}" here` : "Nobody in this part of the list"}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("")
                    replaceInAddress("show", null)
                  }}
                >
                  Show everyone
                </Button>
              }
            >
              {query && show !== "all" && "They may be in another part of the list."}
            </Empty>
          )}
        </section>
      )}

      <FilesSheet
        open={filesOpen}
        onClose={onFilesClose}
        event={event}
        people={records?.length ?? event.attended + event.registered}
        photos={records ? records.filter((record) => record.has_baby_photo).length : null}
        onPhotosDeleted={() => updateRecords((all) => all.map((record) => ({ ...record, has_baby_photo: false })))}
      />
      <RecordSheet
        id={opened.value}
        event={event}
        listed={records?.find((record) => record.id === opened.value) ?? null}
        place={at < 0 ? null : { number: at + 1, of: shown.length, previous: shown[at - 1]?.id, next: shown[at + 1]?.id }}
        onMove={opened.swap}
        onClose={opened.close}
        onOtherEvent={onOtherEvent}
        onCategory={(id, saved) => updateRecords((all) => all.map((record) => (record.id === id ? { ...record, ...saved } : record)))}
        onCancelled={(id) => {
          updateRecords((all) => all.filter((record) => record.id !== id))
          onCountsChanged()
          // They may have moved on to someone else while it was saving.
          if (new URLSearchParams(window.location.search).get("record") === id) opened.close()
        }}
      />
    </>
  )
}

function Summary({ records, event }: { records: AttendanceRecord[]; event: ConsoleEvent }) {
  const { line, detail } = summaryOf(records, event)
  return (
    <div className="min-w-0">
      <h2 className="title-lg tabular-nums">{line}</h2>
      {detail && <p className="mt-0.5 tabular-nums text-muted-foreground">{detail}</p>}
    </div>
  )
}

function NobodyYet({ event }: { event: ConsoleEvent }) {
  if (event.mode === "retreat") {
    return (
      <Empty
        title="Nobody has signed up yet"
        action={
          <Button variant="outline" asChild>
            <Link href={`/admin/events/${event.id}`}>Get the sign-up link</Link>
          </Button>
        }
      >
        Send the link to the group chat. Everyone who signs up is listed here.
      </Empty>
    )
  }
  const ahead = event.phase === "upcoming"
  return (
    <Empty
      title={ahead ? "This one hasn't happened yet" : "Nobody is on this list yet"}
      action={
        ahead ? undefined : (
          <Button variant="outline" asChild>
            <Link href={`/admin/checkin?event=${event.id}`}>Open the door list</Link>
          </Button>
        )
      }
    >
      {ahead ? "People are listed here once they say they're coming, or check in." : "Add the people who came from the door list."}
    </Empty>
  )
}

/** After a record closes, put the keyboard back on the row it was about, wherever Previous and Next led. */
function useFocusOnReturn(openId: string | null) {
  const last = useRef<string | null>(null)
  useEffect(() => {
    const closed = last.current
    last.current = openId
    if (openId || !closed) return
    const rows = document.querySelectorAll<HTMLElement>("[data-record]")
    // Each person is in the page twice, for phones and for desktops, with one of them hidden.
    Array.from(rows)
      .find((row) => row.dataset.record === closed && row.offsetParent !== null)
      ?.focus()
  }, [openId])
}
