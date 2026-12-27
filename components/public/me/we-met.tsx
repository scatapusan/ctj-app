"use client"

import { useId, useRef, useState } from "react"
import { list } from "@/components/public/me/circle"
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
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import type { MyCircle, MyMeeting, StudyBrief } from "@/lib/api-types"
import { formatRefs, parseRefs } from "@/lib/bible/refs"
import { likelyDay } from "@/lib/discipling-rules"
import { whenShort } from "@/lib/event-texts"
import { addDays, isDay, weekday } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** What someone has put in so far. */
export interface MeetingDraft {
  /** Made with the form, so a second try after a lost reply is the same meeting. */
  id: string
  day: string
  people: string[]
  /** A lesson's id, or one of the three below. */
  read: string
  passage: string
  /** What's on file, when they're putting that right. */
  earlier: MyMeeting | null
}
const NOTHING = "nothing"
const SOMETHING_ELSE = "else"
/** What it says on file, whatever that was. */
const THE_SAME = "same"

interface Group {
  lifelineId: string | null
  /** 'Parang Lifeline', or 'Kyla E.' */
  name: string
  /** Everyone who may have been there. */
  people: { memberId: string; name: string }[]
  lessons: { study: Pick<StudyBrief, "id" | "title" | "passage">; why: string }[]
  start: Pick<MeetingDraft, "day" | "people">
  /** The last time they met. */
  onFile: MyMeeting | null
}

/** Who they met with, by the id of a Lifeline they lead or of someone they disciple. */
export function groupFor(circle: MyCircle, id: string, me: string, today: string): Group | null {
  const { thisWeek, disciples } = circle
  const lifeline = circle.lifelines.find((one) => one.id === id)
  if (lifeline) {
    const others = [...lifeline.leaders, ...lifeline.people].flatMap(({ memberId, name }) => (memberId ? [{ memberId, name }] : []))
    const { study, onFile } = lifeline
    return {
      lifelineId: lifeline.id,
      name: lifeline.name,
      people: [{ memberId: me, name: "You" }, ...others],
      lessons: study ? [{ study, why: study.id === thisWeek?.id ? "This week's lesson" : "What you're reading" }] : [],
      start: { day: likelyDay(lifeline, onFile ? [onFile.day] : [], today), people: [me] },
      onFile,
    }
  }
  const disciple = disciples.find((one) => one.memberId === id)
  if (!disciple) return null
  const { name, next, onFile } = disciple
  return {
    lifelineId: null,
    name,
    people: disciples.map((one) => ({ memberId: one.memberId, name: one.name })),
    lessons: [
      ...(next && next.id !== thisWeek?.id ? [{ study: next, why: `Next for ${name}` }] : []),
      ...(thisWeek ? [{ study: thisWeek, why: "This week's lesson" }] : []),
    ],
    start: { day: today, people: [id] },
    onFile,
  }
}

const LONGER_AGO = "longer"
const recentDays = (today: string) => Array.from({ length: 14 }, (_, ago) => addDays(today, -ago))
function dayLabel(day: string, today: string): string {
  if (day === today) return `Today, ${weekday(day)}`
  return day === addDays(today, -1) ? `Yesterday, ${weekday(day)}` : whenShort(day)
}

const toDraft = (earlier: MyMeeting): MeetingDraft => ({
  id: earlier.id,
  day: earlier.day,
  people: earlier.people.map((one) => one.memberId),
  read: earlier.what ? THE_SAME : NOTHING,
  passage: "",
  earlier,
})

/** A meeting, the way it's sent. */
export interface SentMeeting {
  id: string
  day: string
  people: string[]
  lifelineId: string | null
  studyId: string | null
  passage: string | null
  /** What this changes, as this phone has it. Somebody else may have changed it since. */
  was?: SentMeeting
}
const asItWas = ({ id, day, people, studyId, what }: MyMeeting, lifelineId: string | null): SentMeeting => ({
  id,
  day,
  people: people.map((one) => one.memberId),
  lifelineId,
  studyId,
  passage: what,
})

type Problems = { day?: string; people?: string; passage?: string }

/**
 * "We met": which day, who was there, what they read. Most of it is right from
 * the start, so for two people it's a tap to open and a tap to save.
 *
 * There's nowhere to write what was said, on purpose.
 */
export function WeMet({
  group,
  changing,
  memberId,
  pin,
  today,
  draftBefore,
  onDraft,
  onClose,
  onPin,
  onSaved,
  onRemove,
}: {
  group: Group
  /** They're putting the last time right. */
  changing: boolean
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
  /** With what puts it back as it was on file, if there was anything. */
  onSaved: (id: string, circle: MyCircle, before: SentMeeting | null) => void
  onRemove: (meeting: SentMeeting) => void
}) {
  const { lifelineId, name, start } = group
  const formId = useId()
  const here = useIsHere()
  const [draft, setDraft] = useState<MeetingDraft>(
    () =>
      draftBefore ??
      (changing && group.onFile
        ? toDraft(group.onFile)
        : { id: newId(), ...start, read: group.lessons[0]?.study.id ?? SOMETHING_ELSE, passage: "", earlier: null }),
  )
  const [changed, setChanged] = useState(draftBefore !== undefined)
  const [longerAgo, setLongerAgo] = useState(() => !recentDays(today).includes(draft.day))
  /** The day they say they met this person a second time. */
  const [twiceOn, setTwiceOn] = useState<string | null>(null)
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinChanged, setPinChanged] = useState(false)

  const typedPassage = useRef<HTMLDivElement>(null)

  const { earlier } = draft
  /** Whether there's more to choose from than typing a passage. */
  const choosing = group.lessons.length > 0 || earlier !== null
  const onThatDay = group.onFile?.day === draft.day && group.onFile.id !== draft.id ? group.onFile : null
  /** That day is on file already, so it isn't recorded again. */
  const onFile = earlier || twiceOn === draft.day ? null : onThatDay
  // Whoever was there that time stays in the list, also when they were visiting or have left since.
  const people = [...group.people, ...(earlier?.people ?? []).filter((one) => !group.people.some(({ memberId }) => memberId === one.memberId))]
  const lessons = group.lessons.filter(({ study }) => study.id !== earlier?.studyId)
  const there = people.filter((one) => draft.people.includes(one.memberId))
  const refs = parseRefs(draft.passage)

  function change(patch: Partial<MeetingDraft>) {
    const next = { ...draft, ...patch }
    setDraft(next)
    setChanged(true)
    onDraft(next)
    setProblems({})
  }
  /** Go on with the one that's on file, and whoever they've ticked here themselves. */
  function changeThat(meeting: MyMeeting) {
    const ticked = String(draft.people) === String(start.people) ? [] : draft.people
    const next = toDraft(meeting)
    change({ ...next, people: [...new Set([...next.people, ...ticked])] })
  }

  function findProblems(): Problems {
    const found: Problems = {}
    if (!isDay(draft.day)) found.day = "Pick the day you met."
    // A Lifeline's evening is one meeting, so this one can't move to a day that has its own.
    else if (lifelineId && onThatDay) found.day = "This day is already recorded. Pick another one."
    if (!there.some((one) => one.memberId !== memberId)) found.people = "Tap who was there."
    if (draft.read === SOMETHING_ELSE && !refs && (draft.passage.trim() || choosing)) {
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
    const meeting: SentMeeting = {
      id: draft.id,
      day: draft.day,
      people: there.map((one) => one.memberId),
      lifelineId,
      studyId: draft.read === THE_SAME ? earlier!.studyId : (lesson?.id ?? null),
      // With a lesson too: if it's ever deleted, what they read is still known.
      passage: draft.read === THE_SAME ? earlier!.what : (lesson?.passage ?? (draft.read === SOMETHING_ELSE ? draft.passage : null)),
    }
    const before = earlier && asItWas(earlier, lifelineId)
    try {
      const saved = await api<{ circle: MyCircle }>("/api/attend/met", {
        method: "POST",
        body: { memberId, pin: withPin, ...meeting, was: before ?? undefined },
      })
      onSaved(draft.id, saved.circle, before && { ...before, was: meeting })
    } catch (failure) {
      const onFile = failure instanceof ApiFailure ? (failure.body?.meeting as MyMeeting | undefined) : undefined
      if (!here.current) toast.error("That meeting wasn't saved", { description: messageOf(failure) })
      else if (wantsPin(failure)) setPinChanged(true)
      else if (onFile && !earlier) {
        changeThat(onFile)
        setError(`Not saved yet. ${onFile.recordedBy ?? "Someone"} recorded this day already. Whoever you ticked is ticked there too. Check it, then save.`)
      } else setError(`Not saved. ${messageOf(failure)}`)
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

  // With several to choose from, the ticks say who. Without them, this does.
  const whose = lifelineId ? name : (people.length === 1 || onFile) && `With ${name}`
  return (
    <Sheet
      open
      onClose={onClose}
      dismissible={!changed || onFile !== null}
      title={earlier ? "Change this meeting" : "We met"}
      description={earlier?.recordedBy && earlier.recordedBy !== "You" ? `${name}. ${earlier.recordedBy} recorded this.` : whose}
      footer={
        onFile ? (
          <div className="space-y-3">
            <Button size="lg" className="w-full" onClick={() => changeThat(onFile)}>
              {lifelineId ? "Change who was there" : "Change that one"}
            </Button>
            {!lifelineId && (
              <Button variant="outline" size="lg" className="w-full" onClick={() => setTwiceOn(draft.day)}>
                We met twice that day
              </Button>
            )}
          </div>
        ) : (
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
        )
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-5 pt-1"
        onSubmit={(event) => {
          event.preventDefault()
          if (!onFile) void save(pin)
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
          <p role="status" className="pt-2 text-[1.0625rem] font-bold empty:hidden">
            {onFile && `${onFile.recordedBy ?? "Someone"} recorded this day already.`}
          </p>
          {onFile && (
            <div className="space-y-0.5 rounded-xl border-2 border-foreground bg-card px-3.5 py-3">
              <p className="font-extrabold">{onFile.title ?? onFile.what ?? "You read nothing that time"}</p>
              {onFile.title && <p className="text-[0.9375rem]">{onFile.what}</p>}
              {(lifelineId || onFile.people.length > 1) && <p className="text-[0.9375rem] text-muted-foreground">{list(onFile.people)}</p>}
            </div>
          )}
        </div>

        {!onFile && people.length > 1 && (
          <fieldset data-part="people" className="min-w-0" aria-describedby={problems.people ? `${formId}-people` : undefined}>
            <legend className="mb-1.5 text-[0.9375rem] font-bold">Who was there?</legend>
            <div className="grid grid-cols-two gap-2">
              {lifelineId && (
                <Tick
                  className="col-span-full"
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
            {lifelineId && <p className="mt-1.5 text-sm text-muted-foreground">Someone else came? A core leader can add them.</p>}
          </fieldset>
        )}

        {!onFile && (
          <div className="space-y-3">
            {choosing && (
              <ChoiceGroup
                legend="What did you read?"
                value={draft.read}
                onChange={(read) => {
                  change({ read })
                  // The box to type it in comes in under the last choice, often just out of sight.
                  setTimeout(() => typedPassage.current?.scrollIntoView({ block: "nearest" }))
                }}
                options={[
                  ...(earlier?.what ? [{ value: THE_SAME, label: earlier.title ?? earlier.what, hint: `${earlier.title ? `${earlier.what}. ` : ""}What it says now` }] : []),
                  ...lessons.map(({ study, why }) => ({ value: study.id, label: study.title, hint: `${study.passage}. ${why}` })),
                  { value: NOTHING, label: "Nothing this time" },
                  { value: SOMETHING_ELSE, label: "Something else" },
                ]}
              />
            )}
            {draft.read === SOMETHING_ELSE && (
              <div ref={typedPassage} data-part="passage">
                <Field
                  label={choosing ? "Which passage?" : "What did you read?"}
                  optional={!choosing}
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
        )}

        {!onFile && (
          <p className="text-[0.9375rem] text-muted-foreground">
            What you talked about stays between you, so there&apos;s nowhere to write it. If anyone is in danger, tell the pastor the same day.
          </p>
        )}
        {earlier && (
          <Button variant="link" size="sm" className="px-0 text-destructive" disabled={busy} onClick={() => onRemove(asItWas(earlier, lifelineId))}>
            This didn&apos;t happen, remove it
          </Button>
        )}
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
