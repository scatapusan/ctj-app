"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { lifelinesOf, personIn, walkingWith } from "@/components/admin/disciples/changes"
import { Chosen, LessonLine, PickLesson } from "@/components/admin/disciples/lesson"
import { PickPerson } from "@/components/admin/disciples/pick-person"
import { OrSomeoneNew, SomeoneNew } from "@/components/admin/disciples/someone-new"
import { byName, howManyThere, youAnd } from "@/components/admin/disciples/words"
import { Tick } from "@/components/admin/door/door-row"
import { dayWithWeekday } from "@/components/admin/events/planning"
import { callName, lastHere } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson, DisciplesResponse, Lifeline, Met } from "@/lib/api-types"
import { formatRefs, parseRefs } from "@/lib/bible/refs"
import { leads, nextMeets } from "@/lib/discipling-rules"
import { addDays, daysBetween, isDay, shortDay, weekday } from "@/lib/manila"
import { cn } from "@/lib/utils"

/** What the form holds, and what is sent. */
export type MeetingDraft = Pick<Met, "id" | "day" | "lifelineId" | "people" | "studyId" | "passage">

type Step = "main" | "who" | "new" | "reading"

const TITLES: Record<Exclude<Step, "main">, string> = {
  who: "Who else was there?",
  new: "Someone new",
  reading: "What did you read?",
}

/**
 * "We met": which day, who was there, what you read. For the usual case it's all
 * filled in. There's nowhere to write what was said, and it says so.
 */
export function WeMetSheet({
  data,
  begin,
  correcting,
  problem,
  onSave,
  onRemove,
  onJoined,
  onAdded,
  onClose,
}: {
  data: DisciplesResponse
  /** Asked once, as it opens. A refresh behind the sheet doesn't touch what's been tapped. */
  begin: () => MeetingDraft
  /** It's on file already, and something about it was wrong. */
  correcting: boolean
  /** Why it couldn't be saved a moment ago. */
  problem: string | null
  onSave: (draft: MeetingDraft) => void
  onRemove: () => void
  /** Someone on file came to this Lifeline for the first time. */
  onJoined: (lifeline: Lifeline, person: DisciplePerson) => void
  /** Someone new, who is on file and in the Lifeline since a moment ago. */
  onAdded: (lifeline: Lifeline, person: DisciplePerson) => void
  /** With what they had filled in, if they changed anything. */
  onClose: (draft: MeetingDraft | null) => void
}) {
  const { memberId: me } = useConsole()
  const [start] = useState(begin)
  const [draft, setDraft] = useState(start)
  const [step, setStep] = useState<Step>("main")
  const [typed, setTyped] = useState("")
  const [error, setError] = useState(problem)
  /** Whoever was there when it opened, or came in since. They stay in the list when they're tapped off. */
  const [seen, setSeen] = useState(start.people)

  const { today, studies } = data
  const lifeline = data.lifelines.find((one) => one.id === draft.lifelineId) ?? null
  const there = new Set(draft.people)
  const listed = lifeline ? whoComes(data, lifeline, seen, me) : withThem(data, me, seen)
  const count = draft.people.length

  function set(patch: Partial<MeetingDraft>) {
    setDraft((now) => ({ ...now, ...patch }))
    setError(null)
  }
  const toggle = (memberId: string) => set({ people: there.has(memberId) ? draft.people.filter((id) => id !== memberId) : [...draft.people, memberId] })

  // Another step starts at its top. Coming back, the cursor goes to the button it left from.
  const top = useRef<HTMLDivElement>(null)
  const leftFrom = useRef<string | null>(null)
  useEffect(() => {
    if (step !== "main") top.current?.scrollIntoView()
    else if (leftFrom.current) document.getElementById(leftFrom.current)?.focus()
  }, [step])
  function go(next: Step, from: string) {
    leftFrom.current = from
    setStep(next)
  }
  const back = () => setStep("main")

  function comeIn(person: DisciplePerson, tell: typeof onJoined) {
    tell(lifeline!, person)
    setSeen([...seen, person.memberId])
    set({ people: [...draft.people, person.memberId] })
    back()
  }

  function save() {
    if (!isDay(draft.day) || draft.day > today) return setError("Pick the day you met.")
    onSave(draft)
  }

  const reading = studies.find((study) => study.id === draft.studyId)
  return (
    <Sheet
      open
      onClose={() => (step === "main" ? onClose(draft === start ? null : draft) : back())}
      title={step === "main" ? (correcting ? "Change this meeting" : "We met") : TITLES[step]}
      description={
        step === "main"
          ? (lifeline?.name ?? youAnd(listed.filter((person) => there.has(person.memberId))))
          : step === "who" || step === "new"
            ? `They'll be in ${lifeline!.name} from now on.`
            : undefined
      }
      footer={
        step === "main" && (
          <div className="space-y-2.5">
            <FormError>{error}</FormError>
            <Button size="lg" className="w-full" disabled={count === 0} onClick={save}>
              {count === 0 ? "Tap who was there" : lifeline ? `Save, ${howManyThere(count)}` : "Save"}
            </Button>
          </div>
        )
      }
    >
      <div ref={top} />
      {step === "main" && (
        <div className="space-y-6 pt-1">
          <WhichDay value={draft.day} days={likelyDays(lifeline, today)} today={today} onChange={(day) => set({ day })} />

          {(lifeline || listed.length > 1) && (
            <section aria-labelledby="who-was-there">
              <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
                <h3 id="who-was-there" className="text-[15px] font-bold">
                  Who was there?
                </h3>
                {lifeline && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => set({ people: [...new Set([...draft.people, ...listed.map((person) => person.memberId)])] })}
                  >
                    Everyone was there
                  </Button>
                )}
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {listed.map((person) => (
                  <li key={person.memberId} className="min-w-0">
                    <Tile person={person} here={there.has(person.memberId)} isMe={person.memberId === me} onTap={() => toggle(person.memberId)} />
                  </li>
                ))}
              </ul>
              {lifeline && (
                <Button id="someone-else" variant="outline" className="mt-2 w-full border-dashed" onClick={() => go("who", "someone-else")}>
                  Someone else was there
                </Button>
              )}
            </section>
          )}

          <section aria-labelledby="what-you-read">
            <h3 id="what-you-read" className="mb-2 text-[15px] font-bold">
              What did you read?
            </h3>
            <Chosen id="change-reading" onChange={() => go("reading", "change-reading")}>
              {reading ? <LessonLine study={reading} /> : <p className="px-1 font-extrabold">{draft.passage ?? "Nothing this time"}</p>}
            </Chosen>
          </section>

          <p className="text-[15px] text-muted-foreground">
            There&apos;s nowhere to write what you talked about, on purpose. That stays between you.
          </p>
          {correcting && (
            <Button variant="link" size="sm" className="px-0 text-destructive" onClick={onRemove}>
              This didn&apos;t happen, remove it
            </Button>
          )}
        </div>
      )}

      {step === "who" && lifeline && (
        <PickPerson
          people={data.people.filter((person) => !listed.includes(person))}
          suggested={data.people.filter((person) => !listed.includes(person) && lifelinesOf(data.lifelines, person.memberId).length === 0)}
          detail={(person) => lifelinesOf(data.lifelines, person.memberId)[0]?.name ?? lastHere(person.lastSeen, today)}
          onPick={(person) => comeIn(person, onJoined)}
          otherwise={(typedSoFar, found) => (
            <OrSomeoneNew
              typed={typedSoFar}
              found={found}
              onNew={() => {
                setTyped(typedSoFar)
                setStep("new")
              }}
            />
          )}
        />
      )}
      {step === "new" && lifeline && (
        <SomeoneNew
          lifelineId={lifeline.id}
          typed={typed}
          onAdded={(person) => comeIn(person, onAdded)}
          onExisting={(memberId) => {
            const person = personIn(data, memberId)
            if (!person || listed.includes(person)) {
              // In it already, only spelled another way.
              set({ people: [...new Set([...draft.people, memberId])] })
              back()
            } else comeIn(person, onJoined)
          }}
          onBack={() => setStep("who")}
        />
      )}

      {step === "reading" && (
        <div className="space-y-6">
          <PassageField
            onUse={(passage) => {
              set({ studyId: null, passage })
              back()
            }}
          />
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              set({ studyId: null, passage: null })
              back()
            }}
          >
            Nothing this time
          </Button>
          <PickLesson
            studies={studies}
            current={draft.studyId}
            note={(study) => readBefore(study.id, lifeline, listed, today)}
            onPick={(study) => {
              set({ studyId: study.id, passage: study.passage })
              back()
            }}
          />
        </div>
      )}
    </Sheet>
  )
}

/** Who is in it, and anyone else who was there that time. Whoever is holding the phone comes first, then who leads. */
function whoComes(data: DisciplesResponse, lifeline: Lifeline, there: string[], me: string): DisciplePerson[] {
  const roleOf = new Map(lifeline.people.map((person) => [person.memberId, person.role]))
  const place = ({ memberId }: DisciplePerson) => (memberId === me ? 0 : leads(roleOf.get(memberId) ?? "member") ? 1 : 2)
  return data.people
    .filter((person) => roleOf.has(person.memberId) || there.includes(person.memberId))
    .sort((a, b) => place(a) - place(b) || byName(a, b))
}

/** One on one it's already them. Some disciplers meet with two or three together, so the others are there to tap. */
function withThem(data: DisciplesResponse, me: string, people: string[]): DisciplePerson[] {
  const mine = walkingWith(data, me)
  const them = data.people.filter((person) => people.includes(person.memberId))
  return them.every((person) => mine.includes(person)) ? mine.sort(byName) : them
}

/** 'You read this on Dec 12', so nobody goes through the same lesson twice without meaning to. */
export function readBefore(studyId: string, lifeline: (Lifeline & { met: Met[] }) | null, people: DisciplePerson[], today: string): string | null {
  if (!lifeline) return people.some((person) => person.covered.includes(studyId)) ? "Read already" : null
  const met = lifeline.met.find((one) => one.studyId === studyId)
  return met ? `You read this on ${shortDay(met.day, today)}` : null
}

/** Today, and the last time they should have met. One on one that can be any day, so it's yesterday. */
function likelyDays(lifeline: Lifeline | null, today: string): string[] {
  const usual = lifeline && nextMeets(lifeline, today)
  return [today, addDays(usual ?? today, usual ? -7 : -1)]
}

function dayName(day: string, today: string): string {
  const ago = daysBetween(day, today)
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : `${weekday(day, "short")}, ${shortDay(day, today)}`
}

function WhichDay({ value, days, today, onChange }: { value: string; days: string[]; today: string; onChange: (day: string) => void }) {
  const [other, setOther] = useState(!days.includes(value))
  return (
    <section aria-labelledby="which-day">
      <h3 id="which-day" className="mb-1 text-[15px] font-bold">
        Which day?
      </h3>
      <FilterChips
        label="Which day?"
        className="flex-wrap"
        value={other ? "other" : value}
        onChange={(next) => {
          setOther(next === "other")
          if (next !== "other") onChange(next)
        }}
        options={[...days.map((day) => ({ value: day, label: dayName(day, today) })), { value: "other", label: "Other day" }]}
      />
      {other && (
        <Field label="The day you met" className="mt-3" hint={isDay(value) ? dayWithWeekday(value) : undefined}>
          <Input type="date" max={today} value={value} onChange={(event) => onChange(event.target.value)} className="tabular-nums" />
        </Field>
      )}
    </section>
  )
}

/** Someone who may have been there. As at the door: dashed until they're tapped, then solid and green. */
function Tile({ person, here, isMe, onTap }: { person: DisciplePerson; here: boolean; isMe: boolean; onTap: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={here}
      onClick={onTap}
      className={cn(
        "flex min-h-16 w-full touch-manipulation items-center gap-2.5 rounded-xl border-2 border-foreground px-2.5 py-2 text-left",
        here ? "bg-leaf" : "border-dashed bg-card",
      )}
    >
      <span className="relative shrink-0">
        <PersonAvatar name={`${callName(person)} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-10" />
        {here && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-foreground text-primary">
            <Tick className="size-5" />
          </span>
        )}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="line-clamp-2 break-words font-extrabold">{isMe ? "You" : callName(person)}</span>
        <span className={cn("block truncate text-sm", !here && "text-muted-foreground")}>{isMe ? callName(person) : person.lastName}</span>
      </span>
    </button>
  )
}

function PassageField({ onUse }: { onUse: (passage: string) => void }) {
  const [text, setText] = useState("")
  const [wrong, setWrong] = useState(false)
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const refs = parseRefs(text)
        if (refs) onUse(formatRefs(refs))
        else setWrong(true)
      }}
      className="flex items-start gap-2.5"
    >
      <Field label="Any passage" className="flex-1" error={wrong ? "We couldn't find that. Type it like this: John 15:1-8." : null}>
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setWrong(false)
          }}
          placeholder="John 15:1-8"
          autoComplete="off"
          maxLength={160}
        />
      </Field>
      <Button type="submit" variant="outline" className="mt-7 shrink-0">
        Use it
      </Button>
    </form>
  )
}
