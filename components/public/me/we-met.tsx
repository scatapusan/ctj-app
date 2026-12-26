"use client"

import { useId, useRef, useState } from "react"
import { PinAgain, wantsPin } from "@/components/public/me/pin-again"
import type { Profile } from "@/components/public/me/profile"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Sheet } from "@/components/ui/sheet"
import { api, messageOf } from "@/lib/api-client"
import type { MyCircle, StudyBrief } from "@/lib/api-types"
import { formatRefs, parseRefs } from "@/lib/bible/refs"
import { whenShort } from "@/lib/event-texts"
import { addDays, isDay, parseDay, weekday } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** What someone has put in so far. */
export interface MeetingDraft {
  /** Made with the form, so a second try after a lost reply is the same meeting. */
  id: string
  day: string
  people: string[]
  /** A lesson's id, or one of the two below. */
  read: string
  passage: string
}
const NOTHING = "nothing"
const SOMETHING_ELSE = "else"

interface Group {
  lifelineId: string | null
  /** 'Parang Lifeline', or 'Kyla E.' */
  name: string
  /** Everyone who may have been there. */
  people: { memberId: string; name: string }[]
  lessons: { study: StudyBrief; why: string }[]
  start: Pick<MeetingDraft, "day" | "people">
}

/** The last day it usually meets, today included. */
const lastUsualDay = (day: number | null, today: string) =>
  day === null ? today : addDays(today, -((parseDay(today)!.getUTCDay() - day + 7) % 7))

/** Who they met with, by the id of a Lifeline they lead or of someone they disciple. */
export function groupFor(circle: MyCircle, id: string, me: string, today: string): Group | null {
  const { thisWeek, disciples } = circle
  const lifeline = circle.lifelines.find((one) => one.id === id)
  if (lifeline) {
    const others = [...lifeline.leaders, ...lifeline.people].flatMap(({ memberId, name }) => (memberId ? [{ memberId, name }] : []))
    const { study } = lifeline
    return {
      lifelineId: lifeline.id,
      name: lifeline.name,
      people: [{ memberId: me, name: "You" }, ...others],
      lessons: study ? [{ study, why: study.id === thisWeek?.id ? "This week's lesson" : "What you're reading" }] : [],
      start: { day: lastUsualDay(lifeline.day, today), people: [me] },
    }
  }
  const disciple = disciples.find((one) => one.memberId === id)
  if (!disciple) return null
  const { name, next } = disciple
  return {
    lifelineId: null,
    name,
    people: disciples.map((one) => ({ memberId: one.memberId, name: one.name })),
    lessons: [
      ...(next && next.id !== thisWeek?.id ? [{ study: next, why: `Next for ${name}` }] : []),
      ...(thisWeek ? [{ study: thisWeek, why: "This week's lesson" }] : []),
    ],
    start: { day: today, people: [id] },
  }
}

const LONGER_AGO = "longer"
const recentDays = (today: string) => Array.from({ length: 14 }, (_, ago) => addDays(today, -ago))
function dayLabel(day: string, today: string): string {
  if (day === today) return `Today, ${weekday(day)}`
  return day === addDays(today, -1) ? `Yesterday, ${weekday(day)}` : whenShort(day)
}

type Problems = { day?: string; people?: string; passage?: string }

/**
 * "We met": which day, who was there, what they read. Most of it is right from
 * the start, so for two people it's a tap to open and a tap to save.
 *
 * There's nowhere to write what was said, on purpose.
 */
export function WeMet({
  circle,
  group,
  memberId,
  pin,
  today,
  draftBefore,
  onDraft,
  onClose,
  onPin,
  onSaved,
}: {
  circle: MyCircle
  group: Group
  memberId: string
  pin: string
  today: string
  /** To carry on with, if the page locked itself before it was saved. */
  draftBefore?: MeetingDraft
  /** Every time something changes, in case that happens. */
  onDraft: (draft: MeetingDraft) => void
  onClose: () => void
  /** Their PIN was changed somewhere else, and they've just typed the new one. */
  onPin: (pin: string, profile: Profile) => void
  onSaved: (id: string, circle: MyCircle) => void
}) {
  const { lifelineId, name, people, lessons, start } = group
  const formId = useId()
  const here = useIsHere()
  const [draft, setDraft] = useState<MeetingDraft>(
    () => draftBefore ?? { id: newId(), ...start, read: lessons[0]?.study.id ?? SOMETHING_ELSE, passage: "" },
  )
  const [changed, setChanged] = useState(draftBefore !== undefined)
  const [longerAgo, setLongerAgo] = useState(() => !recentDays(today).includes(draft.day))
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinChanged, setPinChanged] = useState(false)

  const typedPassage = useRef<HTMLDivElement>(null)

  const there = people.filter((one) => draft.people.includes(one.memberId))
  const refs = parseRefs(draft.passage)
  const withThem = lifelineId
    ? circle.lifelines.filter((one) => one.id === lifelineId)
    : circle.disciples.filter((one) => draft.people.includes(one.memberId))
  const recorded = withThem.some((one) => one.lastMet?.day === draft.day)

  function change(patch: Partial<MeetingDraft>) {
    const next = { ...draft, ...patch }
    setDraft(next)
    setChanged(true)
    onDraft(next)
    setProblems({})
  }

  function findProblems(): Problems {
    const found: Problems = {}
    if (!isDay(draft.day)) found.day = "Pick the day you met."
    // Whoever leads it and whoever helps may both be writing it down on the way home. It was one evening.
    else if (lifelineId && recorded) found.day = "This day is already recorded. Pick another one."
    if (!there.some((one) => one.memberId !== memberId)) found.people = "Tap who was there."
    if (draft.read === SOMETHING_ELSE && !refs && (draft.passage.trim() || lessons.length > 0)) {
      found.passage = draft.passage.trim()
        ? "We couldn't find that passage. Type it like this: John 15:1-8."
        : "Type the passage, or tap Nothing this time."
    }
    return found
  }

  async function save(withPin: string) {
    if (busy) return
    setError(null)
    const found = findProblems()
    setProblems(found)
    const [first] = Object.keys(found)
    if (first) {
      document.getElementById(formId)?.querySelector<HTMLElement>(`[data-part="${first}"] :is(input, select, button)`)?.focus()
      return
    }

    setBusy(true)
    const lesson = lessons.find((one) => one.study.id === draft.read)?.study
    try {
      const saved = await api<{ circle: MyCircle }>("/api/attend/met", {
        method: "POST",
        body: {
          memberId,
          pin: withPin,
          id: draft.id,
          day: draft.day,
          people: there.map((one) => one.memberId),
          lifelineId,
          studyId: lesson?.id ?? null,
          // With a lesson too: if it's ever deleted, what they read is still known.
          passage: lesson?.passage ?? (draft.read === SOMETHING_ELSE ? draft.passage : null),
        },
      })
      onSaved(draft.id, saved.circle)
    } catch (failure) {
      if (!here.current) toast.error("That meeting wasn't saved", { description: messageOf(failure) })
      else if (wantsPin(failure)) setPinChanged(true)
      else setError(`Not saved. ${messageOf(failure)}`)
    } finally {
      setBusy(false)
    }
  }

  if (pinChanged) {
    return (
      <PinAgain
        memberId={memberId}
        onClose={onClose}
        onOpen={(newPin, profile) => {
          onPin(newPin, profile)
          setPinChanged(false)
          void save(newPin)
        }}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dismissible={!changed}
      title="We met"
      description={lifelineId ? name : people.length === 1 && `With ${name}`}
      footer={
        <div className="space-y-3">
          <FormError>{error}</FormError>
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="outline" size="lg" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form={formId} size="lg" busy={busy} busyLabel="Saving">
              Save
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-5 pt-1"
        onSubmit={(event) => {
          event.preventDefault()
          void save(pin)
        }}
      >
        <div className="space-y-2">
          <div data-part={longerAgo ? undefined : "day"}>
            <Field label="Which day?" error={longerAgo ? undefined : problems.day}>
              <NativeSelect
                value={longerAgo ? LONGER_AGO : draft.day}
                onChange={(event) => {
                  const longer = event.target.value === LONGER_AGO
                  setLongerAgo(longer)
                  change({ day: longer ? "" : event.target.value })
                }}
              >
                {recentDays(today).map((day) => (
                  <option key={day} value={day}>
                    {dayLabel(day, today)}
                  </option>
                ))}
                <option value={LONGER_AGO}>Longer ago</option>
              </NativeSelect>
            </Field>
          </div>
          {longerAgo && (
            <div data-part="day">
              <Field label="Date" error={problems.day}>
                <Input type="date" max={today} value={draft.day} onChange={(event) => change({ day: event.target.value })} className="tabular-nums" />
              </Field>
            </div>
          )}
          <p role="status" className="text-[15px] font-bold empty:hidden">
            {recorded && !problems.day && `This day is already recorded. ${lifelineId ? "Met on another day too? Pick it above." : "Saving adds another one."}`}
          </p>
        </div>

        {people.length > 1 && (
          <fieldset data-part="people" className="min-w-0" aria-describedby={problems.people ? `${formId}-people` : undefined}>
            <legend className="mb-1.5 text-[15px] font-bold">Who was there?</legend>
            <div className="grid grid-cols-2 gap-2">
              {lifelineId && (
                <Tick
                  className="col-span-2"
                  checked={there.length === people.length}
                  onChange={(on) => change({ people: on ? people.map((one) => one.memberId) : [memberId] })}
                >
                  Everyone
                </Tick>
              )}
              {people.map((person) => (
                <Tick
                  key={person.memberId}
                  checked={draft.people.includes(person.memberId)}
                  onChange={(on) =>
                    change({ people: on ? [...draft.people, person.memberId] : draft.people.filter((one) => one !== person.memberId) })
                  }
                >
                  {person.name}
                </Tick>
              ))}
            </div>
            {problems.people && (
              <p id={`${formId}-people`} className="mt-1.5 text-sm font-bold text-destructive">
                {problems.people}
              </p>
            )}
            {lifelineId && <p className="mt-1.5 text-sm text-muted-foreground">Someone new came? A core leader can add them to the Lifeline.</p>}
          </fieldset>
        )}

        <div className="space-y-3">
          {lessons.length > 0 && (
            <ChoiceGroup
              legend="What did you read?"
              value={draft.read}
              onChange={(read) => {
                change({ read })
                // The box to type it in comes in under the last choice, often just out of sight.
                setTimeout(() => typedPassage.current?.scrollIntoView({ block: "nearest" }))
              }}
              options={[
                ...lessons.map(({ study, why }) => ({ value: study.id, label: study.title, hint: `${study.passage}. ${why}` })),
                { value: NOTHING, label: "Nothing this time" },
                { value: SOMETHING_ELSE, label: "Something else" },
              ]}
            />
          )}
          {draft.read === SOMETHING_ELSE && (
            <div ref={typedPassage} data-part="passage">
              <Field
                label={lessons.length > 0 ? "Which passage?" : "What did you read?"}
                optional={lessons.length === 0}
                error={problems.passage}
                hint={refs ? formatRefs(refs) : !problems.passage && "The book, the chapter and the verses."}
              >
                <Input
                  value={draft.passage}
                  onChange={(event) => change({ passage: event.target.value })}
                  placeholder="John 15:1-8"
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={160}
                />
              </Field>
            </div>
          )}
        </div>

        <p className="text-[15px] text-muted-foreground">
          What you talked about stays between you, so there&apos;s nowhere to write it. If anyone is in danger, tell the pastor the same day.
        </p>
      </form>
    </Sheet>
  )
}

/** One person, or everyone. Solid means they were there. */
function Tick({
  checked,
  onChange,
  className,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <label
      className={cn(
        "flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-xl border-2 bg-card px-3 py-2 font-bold leading-tight",
        checked ? "border-foreground" : "border-dashed border-border",
        className,
      )}
    >
      <Checkbox checked={checked} onCheckedChange={(on) => onChange(on === true)} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </label>
  )
}
