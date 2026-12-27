"use client"

import { useEffect, useId, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { dayWithWeekday, lastFellowship, nameForDay, suggestDay } from "@/components/admin/events/planning"
import { notSaidYet, StudyFields, type Studying } from "@/components/admin/events/study-fields"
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

interface Draft extends Studying {
  name: string
  day: string
  time: string
  place: string
  note: string
  mode: ConsoleEvent["mode"]
  visible: boolean
}

/** Under the names the server uses. */
const toSend = (draft: Draft): Record<string, unknown> => ({
  name: draft.name,
  event_date: draft.day,
  start_time: draft.time,
  location: draft.place,
  description: draft.note,
  registration_mode: draft.mode,
  is_active: draft.visible,
  study_id: draft.lessonId || null,
  passage: draft.passage.trim() || null,
})

const blank = (today: string): Draft => ({
  name: "",
  day: today,
  time: "",
  place: "",
  note: "",
  mode: "checkin",
  visible: true,
  what: "nothing",
  lessonId: "",
  passage: "",
})

const fromEvent = (event: ConsoleEvent): Draft => ({
  name: event.name,
  day: event.day,
  time: event.startTime?.slice(0, 5) ?? "",
  place: event.location ?? "",
  note: event.description ?? "",
  mode: event.mode,
  visible: event.visible,
  what: event.studyId ? "lesson" : event.passage ? "passage" : "nothing",
  lessonId: event.studyId ?? "",
  passage: event.passage ?? "",
})

/**
 * What was typed, kept in this tab until it's saved or left on purpose. On an
 * iPhone, a swipe back takes the form away without asking anyone.
 */
interface Kept {
  id: string
  start: Draft
  draft: Draft
  copying: boolean
}
const keptAs = (which: string) => `ctj-event-form-${which}`

function readKept(which: string): Kept | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(keptAs(which)) ?? "null") as Kept | null
  } catch {
    return null
  }
}

function keep(which: string, kept: Kept | null) {
  try {
    if (kept) window.sessionStorage.setItem(keptAs(which), JSON.stringify(kept))
    else window.sessionStorage.removeItem(keptAs(which))
  } catch {
    // Private mode, or storage is full. The form still works.
  }
}

const differences = (now: Draft, before: Draft) => {
  const saved = toSend(before)
  return Object.fromEntries(Object.entries(toSend(now)).filter(([name, value]) => value !== saved[name]))
}

interface EventFormProps {
  list: EventsResponse
  /** The event being changed. Leave out to make a new one. */
  event?: ConsoleEvent
  /** They came to say what we're studying. */
  forStudy?: boolean
  onClose: () => void
  onSaved: (id: string) => void
  /** The reply never came, so it may or may not have been saved. */
  onUnsure: () => void
}

/** Make or change an event. Render it only while it's open. */
export function EventForm({ list, event, forStudy = false, onClose, onSaved, onUnsure }: EventFormProps) {
  const { today, events, hasDetails, hasStudy } = list
  const { call, isAdmin } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const formId = useId()

  const last = event ? null : lastFellowship(events)
  const sameAgain = (): Draft => {
    if (!last) return blank(today)
    const day = suggestDay(today, events)
    return { ...blank(today), name: nameForDay(last.name, day), day, time: last.startTime?.slice(0, 5) ?? "", place: last.location ?? "" }
  }

  const which = event?.id ?? "new"
  const [found] = useState(() => {
    const kept = readKept(which)
    // It may have been saved after all, with only the reply lost.
    const saved = kept && (event ? Object.keys(differences(kept.draft, fromEvent(event))).length === 0 : events.some(({ id }) => id === kept.id))
    return saved ? null : kept
  })
  const [carriedOn, setCarriedOn] = useState(found !== null)
  // Made with the form, so a second try after a lost reply can't make a second event.
  const [id] = useState(() => event?.id ?? found?.id ?? newId())
  const [start, setStart] = useState<Draft>(() => found?.start ?? (event ? fromEvent(event) : sameAgain()))
  const [draft, setDraft] = useState(() => found?.draft ?? start)
  const [copying, setCopying] = useState(found ? found.copying : last !== null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const change = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }))
  const changes = differences(draft, start)
  const changed = Object.keys(changes).length > 0

  useEffect(() => keep(which, changed ? { id, start, draft, copying } : null), [which, changed, id, start, draft, copying])

  function startFrom(copy: boolean) {
    startOver(copy ? sameAgain() : blank(today))
    setCopying(copy)
  }

  function startOver(next: Draft) {
    setStart(next)
    setDraft(next)
    setTried(false)
    setCarriedOn(false)
  }

  const dayOk = isDay(draft.day)
  const moved = event !== undefined && dayOk && draft.day !== start.day
  const sameDay = dayOk ? events.filter((other) => other.day === draft.day && other.id !== id) : []
  const betterName = dayOk && (!event || moved) ? nameForDay(draft.name, draft.day) : draft.name

  async function close() {
    if (busy) return
    if (changed) {
      const leave = await confirm({
        title: event ? "Leave without saving?" : "Leave without creating it?",
        body: "What you typed here will be gone.",
        confirmLabel: "Leave",
        cancelLabel: "Keep editing",
      })
      if (!leave) return
    }
    keep(which, null)
    onClose()
  }

  function done(savedAs: string) {
    keep(which, null)
    onSaved(savedAs)
  }

  async function save(submitted: React.FormEvent) {
    submitted.preventDefault()
    if (busy) return
    setTried(true)
    setError(null)
    const missing = !draft.name.trim() ? "name" : !dayOk ? "day" : notSaidYet(draft) ? "study" : null
    if (missing) return document.getElementById(`${formId}-${missing}`)?.focus()
    if (event && !changed) return onClose()
    setBusy(true)
    try {
      // Only what this leader changed. Someone may have moved or cancelled the
      // event since the form opened, and the rest of it would undo that.
      if (event) {
        await call(`/api/admin/events/${id}`, { method: "PATCH", body: changes })
        done(id)
      } else {
        const made = await call<{ event: ConsoleEvent }>("/api/admin/events", { method: "POST", body: { id, ...toSend(draft) } })
        done(made.event.id)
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
              {draft.visible ? "Everyone can see this, except the note for leaders." : "Only leaders will see this event."}
            </p>
          </div>
        }
      >
        <form id={formId} onSubmit={save} noValidate className="space-y-5 pt-1">
          {carriedOn && (
            <p className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3.5 py-1.5 text-[0.9375rem]">
              <span>Here&apos;s what you were typing.</span>
              <button
                type="button"
                onClick={() => startOver(event ? fromEvent(event) : copying ? sameAgain() : blank(today))}
                className="link min-h-11 shrink-0"
              >
                Start over
              </button>
            </p>
          )}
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

          {hasStudy && <StudyFields id={`${formId}-study`} value={draft} tried={tried} startHere={forStudy} onChange={change} />}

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
  return <p className="rounded-lg bg-secondary px-3.5 py-2.5 text-[0.9375rem] font-bold">{children}</p>
}
