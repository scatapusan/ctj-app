"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { Chevron } from "@/components/admin/person-line"
import { arrivalLabel, CATEGORIES, signUpLabel, type AttendanceRecord, type FullRecord } from "@/components/admin/records/record"
import { StatusTag } from "@/components/admin/records/record-list"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent } from "@/lib/api-types"
import { messageOf } from "@/lib/api-client"
import { arrivedAt, signedUpAt } from "@/lib/attendance-times"
import { treatAsMinor } from "@/lib/insights"
import { dialable, formatMobile } from "@/lib/mobile"
import { toast } from "@/lib/toast"
import type { RetreatCategory, RetreatSelection } from "@/lib/types"

type SavedCategory = Pick<AttendanceRecord, "category" | "is_core">

interface RecordActions {
  onCategory: (id: string, saved: SavedCategory) => void
  onCancelled: (id: string) => void
}

interface RecordSheetProps extends RecordActions {
  /** Null keeps it closed. */
  id: string | null
  event: ConsoleEvent
  /** The same person's row, so their name is there before the rest has loaded. */
  listed: AttendanceRecord | null
  /** Where they are in the list behind. Null when they aren't in it. */
  place: { number: number; of: number; previous?: string; next?: string } | null
  onMove: (id: string) => void
  onClose: () => void
  onOtherEvent: (eventId: string) => void
  /** Where the keyboard goes when their row is gone from it. */
  list: React.RefObject<HTMLElement | null>
}

/** Someone's row in the list behind. They're in the page twice, for phones and for laptops, with one of the two hidden. */
const rowOf = (id: string | null) =>
  [...document.querySelectorAll<HTMLElement>("[data-record]")].find((row) => row.dataset.record === id && row.offsetParent !== null) ?? null

/**
 * One person's own answers: their address, their guardian's number, their baby
 * photo. Fetched when a leader opens them and dropped when they close, so the
 * list behind never holds a whole retreat's details.
 */
export function RecordSheet({ id, event, listed, place, onMove, onClose, onOtherEvent, list, ...actions }: RecordSheetProps) {
  const { data, error, reload, setData } = useLeaderData<{ record: FullRecord }>(id && `/api/admin/attendance/${id}`)
  // While Next loads, the last person's answers are still in hand. Never show them under the next name.
  const record = data?.record.id === id ? data.record : null

  const elsewhere = record && record.eventId !== event.id ? record.eventId : null
  useEffect(() => {
    if (elsewhere) onOtherEvent(elsewhere)
  }, [elsewhere, onOtherEvent])

  // Previous and Next may have led far from the row it was opened from.
  const about = useRef(id)
  useEffect(() => {
    if (id) about.current = id
  }, [id])

  const name = record?.name ?? listed?.member_name ?? "Record"

  return (
    <Sheet
      open={id !== null}
      onClose={onClose}
      focusAfter={() => rowOf(about.current) ?? list.current}
      title={name}
      footer={
        place &&
        place.of > 1 && (
          <div className="flex items-center justify-between gap-3">
            <MoveButton label="Previous" to={place.previous} onMove={onMove} />
            <span aria-live="polite" aria-atomic="true" className="whitespace-nowrap text-[0.9375rem] font-bold tabular-nums text-muted-foreground">
              {/* Heard, not seen: the title above has changed, and the cursor is still down here. */}
              <span className="sr-only">{name}, </span>
              {place.number} of {place.of}
            </span>
            <MoveButton label="Next" to={place.next} onMove={onMove} />
          </div>
        )
      }
    >
      {record ? (
        <RecordDetails
          key={record.id}
          record={record}
          event={event}
          {...actions}
          onCategory={(recordId, saved) => {
            actions.onCategory(recordId, saved)
            setData((current) =>
              current?.record.id === recordId
                ? { record: { ...current.record, category: saved.category, isCore: saved.is_core } }
                : current,
            )
          }}
        />
      ) : error ? (
        <LoadError message={error} onRetry={reload} />
      ) : (
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading {name}</span>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-28" />
        </div>
      )}
    </Sheet>
  )
}

function MoveButton({ label, to, onMove }: { label: string; to?: string; onMove: (id: string) => void }) {
  // Not `disabled`: at the end of the list that would throw the keyboard out of the sheet.
  return (
    <Button
      variant="outline"
      size="sm"
      aria-disabled={!to || undefined}
      onClick={() => to && onMove(to)}
      className={to ? "w-24 px-2" : "w-24 px-2 border-dashed border-border bg-disabled text-muted-foreground hover:bg-disabled active:scale-100"}
    >
      {label}
    </Button>
  )
}

function RecordDetails({ record, event, onCategory, onCancelled }: { record: FullRecord; event: ConsoleEvent } & RecordActions) {
  const { isAdmin, call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [saving, setSaving] = useState<"category" | "cancel" | null>(null)

  const retreat = event.mode === "retreat"
  const minor = treatAsMinor(record.birthdate, event.day)
  const times = { status: record.status, madeAt: record.registeredAt, attendedAt: record.attendedAt }
  const signedUp = signedUpAt(times, event.mode)
  const arrived = arrivedAt(times, event.mode)
  const firstName = record.nickname || record.firstName || record.name

  async function changeCategory(next: RetreatSelection) {
    const label = CATEGORIES.find((category) => category.value === next)!.label
    if (saving || next === currentCategory(record)) return
    const sure = await confirm({
      title: `Change ${record.name} to ${label}?`,
      body: "Only for this retreat's lists. It doesn't change their profile, or what they can open in the app.",
      confirmLabel: `Change to ${label}`,
      cancelLabel: "Keep it",
      tone: "default",
    })
    if (!sure) return
    setSaving("category")
    try {
      const { record: saved } = await call<{ record: { category: RetreatCategory | null; is_core: boolean } }>(
        "/api/admin/attendance",
        { method: "PATCH", body: { id: record.id, category: next } },
      )
      onCategory(record.id, { category: saved.category, is_core: saved.is_core })
      toast.success(`${record.name} is now ${label}`)
    } catch (error) {
      toast.error(`${record.name}'s group wasn't changed`, { description: messageOf(error) })
    } finally {
      setSaving(null)
    }
  }

  async function cancel() {
    if (saving) return
    const photo = record.hasBabyPhoto ? " and their baby photo" : ""
    const sure = await confirm(
      retreat
        ? {
            title: `Cancel ${record.name}'s sign-up?`,
            body: `This deletes their answers for ${event.name}${photo}, and it can't be undone. Their profile stays, and they can sign up again.`,
            confirmLabel: "Cancel the sign-up",
            cancelLabel: "Keep it",
          }
        : {
            title: `Take ${record.name} off this list?`,
            body: arrived
              ? `It will say they weren't at ${event.name}. Their profile stays, and you can add them again from the door list.`
              : "They said they're coming. This takes that back. Their profile stays.",
            confirmLabel: "Take them off",
            cancelLabel: "Keep them",
          },
    )
    if (!sure) return
    setSaving("cancel")
    try {
      await call(`/api/admin/attendance?id=${record.id}`, { method: "DELETE" })
      toast.success(retreat ? `${record.name}'s sign-up is cancelled` : `${record.name} is off the list`)
      onCancelled(record.id)
    } catch (error) {
      toast.error(`${record.name} is still on the list`, { description: messageOf(error) })
      setSaving(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-lg font-bold leading-snug">
          {[
            record.nickname && `Goes by ${record.nickname}`,
            record.age === null
              ? "No birthday on file"
              : event.phase === "today"
                ? `${record.age} years old`
                : `${record.age} years old on the day`,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.9375rem] tabular-nums text-muted-foreground">
          <StatusTag status={record.status} mode={event.mode} />
          <span>
            {arrived && `Arrived ${arrivalLabel(arrived, event.day)}`}
            {arrived && signedUp && ", signed up "}
            {!arrived && signedUp && (retreat ? "On " : "Told us on ")}
            {signedUp && signUpLabel(signedUp)}
          </span>
        </p>
      </div>

      <dl className="panel divide-y-2 divide-muted px-4">
        {(retreat || record.guardianName || record.guardianContact) && (
          <Contact
            label="Parent or guardian"
            name={record.guardianName}
            number={record.guardianContact}
            none={minor ? "None on file. Ask them who to call." : "Only asked for under 18"}
            urgent={minor}
          />
        )}
        <Contact label="Their own number" name={null} number={record.contactNumber} whose={firstName} none="None on file" />
        <div className="py-3">
          <dt className="text-sm font-bold text-muted-foreground">Address</dt>
          <dd className="select-text break-words font-bold leading-snug">{record.address || <None>None on file</None>}</dd>
        </div>
      </dl>

      {!retreat && minor && (
        <p className="text-[0.9375rem] text-muted-foreground">
          {firstName} {record.age === null ? "has no birthday on file, so may be under 18" : "is under 18"}. Look for a
          parent or guardian&apos;s number on their profile.
        </p>
      )}

      {retreat && (
        <section>
          <h3 className="title-md">Group</h3>
          <FilterChips<RetreatSelection | "">
            label={`Group for ${record.name}`}
            value={currentCategory(record) ?? ""}
            onChange={(next) => next && void changeCategory(next)}
            options={CATEGORIES}
            className="-mx-1 mt-1.5 px-1"
          />
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {saving === "category" ? "Saving" : ""}
          </p>
        </section>
      )}

      {retreat && record.hasBabyPhoto && <BabyPhoto url={record.babyPhotoUrl} name={record.name} />}

      <div className="border-t-2 border-muted pt-2">
        <Link
          href={`/admin/members/${record.memberId}`}
          className="flex min-h-12 items-center justify-between gap-3 rounded-lg font-extrabold hover:underline"
        >
          Open their page
          <Chevron />
        </Link>
        <p className="mt-1 text-sm text-muted-foreground">
          These are personal details. Keep them in the app: no screenshots, no forwarding.
        </p>
      </div>

      {isAdmin && (
        <Button
          variant="outline"
          size="sm"
          onClick={cancel}
          busy={saving === "cancel"}
          busyLabel={retreat ? "Cancelling" : "Taking them off"}
          className="border-destructive text-destructive"
        >
          {retreat ? "Cancel this sign-up" : "Take them off this list"}
        </Button>
      )}
      {confirmDialog}
    </div>
  )
}

const currentCategory = (record: FullRecord): RetreatSelection | null => (record.isCore ? "core" : record.category)

function None({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-muted-foreground">{children}</span>
}

function Contact({
  label,
  name,
  number,
  whose,
  none,
  urgent,
}: {
  label: string
  name: string | null
  number: string | null
  /** For the Call button, when there's no name with the number. */
  whose?: string
  none: string
  /** The one to call first. */
  urgent?: boolean
}) {
  const dial = dialable(number)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-3">
      <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
      <dd className="col-start-1 select-text break-words font-extrabold leading-snug">
        {name && <span className="block">{name}</span>}
        {number ? (
          <span className="block tabular-nums [text-wrap:balance]">{formatMobile(number)}</span>
        ) : name ? (
          <None>No number on file</None>
        ) : (
          <None>{none}</None>
        )}
      </dd>
      {dial && (
        <dd className="col-start-2 row-span-2 row-start-1 self-center">
          <Button asChild size="sm" variant={urgent ? "default" : "outline"}>
            <a href={`tel:${dial}`} aria-label={`Call ${name ?? whose ?? label}`}>
              Call
            </a>
          </Button>
        </dd>
      )}
    </div>
  )
}

function BabyPhoto({ url, name }: { url: string | null; name: string }) {
  const [large, setLarge] = useState(false)
  const [broken, setBroken] = useState(false)
  return (
    <section>
      <h3 className="title-md">Baby photo</h3>
      {!url || broken ? (
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          There&apos;s a photo, but it couldn&apos;t be shown. Close this record and open it again.
        </p>
      ) : (
        <button
          type="button"
          onClick={() => setLarge(!large)}
          aria-expanded={large}
          className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-xl text-left"
        >
          {/* A signed link that only works for an hour, so there is nothing for next/image to cache or resize. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={`${name} as a child`}
            onError={() => setBroken(true)}
            className={
              large
                ? "max-h-photo w-full rounded-xl border-2 border-foreground bg-muted object-contain"
                : "size-28 rounded-xl border-2 border-foreground bg-muted object-cover"
            }
          />
          <span className="flex min-h-11 items-center text-[0.9375rem] font-bold underline underline-offset-4">
            {large ? "Make it smaller" : "Make it bigger"}
          </span>
        </button>
      )}
    </section>
  )
}
