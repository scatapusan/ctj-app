"use client"

import { useId, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { dayWithWeekday, lastFellowship, nameForDay, suggestDay } from "@/components/admin/events/planning"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { SwitchRow } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { EventsResponse } from "@/components/admin/event-switcher"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { ConsoleEvent } from "@/lib/api-types"
import { isDay, relativeDay, startTimeLabel } from "@/lib/manila"
import { newId } from "@/lib/new-id"

interface Draft {
  name: string
  day: string
  time: string
  place: string
  note: string
  mode: ConsoleEvent["mode"]
  visible: boolean
}

/** What the server calls each of them. */
const SENT_AS: Record<keyof Draft, string> = {
  name: "name",
  day: "event_date",
  time: "start_time",
  place: "location",
  note: "description",
  mode: "registration_mode",
  visible: "is_active",
}
const FIELDS = Object.keys(SENT_AS) as (keyof Draft)[]
const toSend = (draft: Draft, fields: (keyof Draft)[]) => Object.fromEntries(fields.map((field) => [SENT_AS[field], draft[field]]))

const blank = (today: string): Draft => ({ name: "", day: today, time: "", place: "", note: "", mode: "checkin", visible: true })

const fromEvent = (event: ConsoleEvent): Draft => ({
  name: event.name,
  day: event.day,
  time: event.startTime?.slice(0, 5) ?? "",
  place: event.location ?? "",
  note: event.description ?? "",
  mode: event.mode,
  visible: event.visible,
})

interface EventFormProps {
  list: EventsResponse
  /** The event being changed. Leave out to make a new one. */
  event?: ConsoleEvent
  onClose: () => void
  onSaved: (id: string) => void
  /** The reply never came, so it may or may not have been saved. */
  onUnsure: () => void
}

/** Make or change an event. Render it only while it's open: it starts fresh each time. */
export function EventForm({ list, event, onClose, onSaved, onUnsure }: EventFormProps) {
  const { today, events, hasDetails } = list
  const { call, isAdmin } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const formId = useId()

  const last = event ? null : lastFellowship(events)
  const sameAgain = (): Draft => {
    if (!last) return blank(today)
    const day = suggestDay(today, events)
    return { ...blank(today), name: nameForDay(last.name, day), day, time: last.startTime?.slice(0, 5) ?? "", place: last.location ?? "" }
  }

  // Made with the form, so a second try after a lost reply can't make a second event.
  const [freshId] = useState(newId)
  const id = event?.id ?? freshId
  const [start, setStart] = useState<Draft>(event ? fromEvent(event) : sameAgain)
  const [draft, setDraft] = useState(start)
  const [copying, setCopying] = useState(last !== null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const change = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }))
  const changed = FIELDS.filter((field) => draft[field] !== start[field])

  function startFrom(copy: boolean) {
    const next = copy ? sameAgain() : blank(today)
    setCopying(copy)
    setStart(next)
    setDraft(next)
    setTried(false)
  }

  const dayOk = isDay(draft.day)
  const moved = event !== undefined && dayOk && draft.day !== start.day
  const sameDay = dayOk ? events.filter((other) => other.day === draft.day && other.id !== id) : []
  const betterName = dayOk && (!event || moved) ? nameForDay(draft.name, draft.day) : draft.name

  async function close() {
    if (busy) return
    if (changed.length > 0) {
      const leave = await confirm({
        title: event ? "Leave without saving?" : "Leave without creating it?",
        body: "What you typed here will be gone.",
        confirmLabel: "Leave",
        cancelLabel: "Keep editing",
      })
      if (!leave) return
    }
    onClose()
  }

  async function save(submitted: React.FormEvent) {
    submitted.preventDefault()
    if (busy) return
    setTried(true)
    setError(null)
    if (!draft.name.trim() || !dayOk) {
      document.getElementById(draft.name.trim() ? `${formId}-day` : `${formId}-name`)?.focus()
      return
    }
    if (event && changed.length === 0) return onClose()
    setBusy(true)
    try {
      // Only what this leader changed. Someone may have moved or cancelled the
      // event since the form opened, and the rest of it would undo that.
      if (event) {
        await call(`/api/admin/events/${id}`, { method: "PATCH", body: toSend(draft, changed) })
        onSaved(id)
      } else {
        const made = await call<{ event: ConsoleEvent }>("/api/admin/events", { method: "POST", body: { id, ...toSend(draft, FIELDS) } })
        onSaved(made.event.id)
      }
    } catch (failure) {
      setError(messageOf(failure))
      setBusy(false)
      if (failure instanceof ApiFailure && failure.offline) onUnsure()
    }
  }

  return (
    <>
      <Sheet
        open
        onClose={close}
        title={event ? "Edit event" : "New event"}
        footer={
          <div className="space-y-2.5">
            <FormError>{error}</FormError>
            <Button type="submit" form={formId} size="lg" className="w-full" busy={busy} busyLabel="Saving">
              {event ? "Save changes" : "Create event"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {!draft.visible
                ? "Only leaders will see this event."
                : hasDetails
                  ? "Everyone can see the name, date, time and place."
                  : "Everyone can see the name and date."}
            </p>
          </div>
        }
      >
        <form id={formId} onSubmit={save} noValidate className="space-y-5 pt-1">
          {last && (
            <ChoiceGroup
              legend="Start from"
              value={copying ? "same" : "new"}
              onChange={(value) => startFrom(value === "same")}
              options={[
                {
                  value: "same",
                  label: "Same as last time",
                  hint: [last.name, startTimeLabel(last.startTime), last.location].filter(Boolean).join(", "),
                },
                { value: "new", label: "Something new" },
              ]}
            />
          )}

          <div>
            <Field label="Name" error={tried && !draft.name.trim() ? "Give the event a name." : null}>
              <Input
                id={`${formId}-name`}
                value={draft.name}
                onChange={(e) => change({ name: e.target.value })}
                maxLength={120}
                autoComplete="off"
                placeholder="Youth & YA Fellowship"
              />
            </Field>
            {betterName !== draft.name && (
              <Button variant="outline" size="sm" className="mt-2 h-auto whitespace-normal py-1.5 text-left" onClick={() => change({ name: betterName })}>
                Use “{betterName}”
              </Button>
            )}
          </div>

          <div className="space-y-2.5">
            <Field
              label="Date"
              error={tried && !dayOk ? "Pick a date." : null}
              hint={dayOk ? <DayNote day={draft.day} today={today} /> : undefined}
            >
              <Input
                id={`${formId}-day`}
                type="date"
                value={draft.day}
                onChange={(e) => change({ day: e.target.value })}
                className="tabular-nums"
              />
            </Field>
            <div role="status" className="space-y-2.5 empty:hidden">
              {sameDay.length > 0 && (
                <Notice>
                  {sameDay.map((other) => other.name).join(" and ")} {sameDay.length === 1 ? "is" : "are"} already on that day.
                </Notice>
              )}
              {moved && event.attended + event.registered > 0 && (
                <Notice>
                  There are people on its list already:{" "}
                  {[event.attended > 0 && `${event.attended} came`, event.registered > 0 && `${event.registered} signed up`]
                    .filter(Boolean)
                    .join(", ")}
                  . They stay on it, with the new date.
                </Notice>
              )}
            </div>
          </div>

          {hasDetails && (
            <>
              <Field label="Start time" optional>
                <Input
                  type="time"
                  value={draft.time}
                  onChange={(e) => change({ time: e.target.value })}
                  className="tabular-nums"
                />
              </Field>
              <Field label="Place" optional>
                <Input
                  value={draft.place}
                  onChange={(e) => change({ place: e.target.value })}
                  maxLength={160}
                  autoComplete="off"
                  placeholder="CTJCC Marikina, 2nd floor"
                />
              </Field>
            </>
          )}

          {isAdmin && (
            <ChoiceGroup
              legend="Kind of event"
              value={draft.mode}
              onChange={(mode) => change({ mode })}
              options={[
                { value: "checkin", label: "Fellowship", hint: "People check in on the day." },
                { value: "retreat", label: "Retreat", hint: "People sign up ahead, and leaders mark them on arrival." },
              ]}
            />
          )}

          <Field label="Note for leaders" optional hint="Only leaders see this.">
            <Textarea value={draft.note} onChange={(e) => change({ note: e.target.value })} maxLength={1000} />
          </Field>

          <SwitchRow
            label="Shown to everyone"
            hint="Turn this off for a cancelled event."
            checked={draft.visible}
            onCheckedChange={(visible) => change({ visible })}
          />
        </form>
      </Sheet>
      {confirmDialog}
    </>
  )
}

/** Date fields show only numbers, and a wrong weekday is how a wrong date gets noticed. */
function DayNote({ day, today }: { day: string; today: string }) {
  return (
    <span className="tabular-nums">
      <strong className="font-extrabold text-foreground">{dayWithWeekday(day)}</strong>, {relativeDay(day, today).toLowerCase()}
    </span>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-secondary px-3.5 py-2.5 text-[15px] font-bold">{children}</p>
}
