"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { asPerson, lifelinesOf, mayChange, personIn } from "@/components/admin/disciples/changes"
import { Chosen, LessonLine, PickLesson } from "@/components/admin/disciples/lesson"
import type { MeetingDraft } from "@/components/admin/disciples/meeting-draft"
import { OnFileAlready } from "@/components/admin/disciples/on-file-already"
import { PickPerson } from "@/components/admin/disciples/pick-person"
import { OrSomeoneNew, SomeoneNew } from "@/components/admin/disciples/someone-new"
import { WhichDay } from "@/components/admin/disciples/which-day"
import { likelyStays, whoComes, WhoWasThere, withThem } from "@/components/admin/disciples/who-was-there"
import { howManyThere, whenRead, whoRecorded, youAnd, youOrThey } from "@/components/admin/disciples/words"
import { lastHere } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson, DisciplesResponse, LifelineWithMeetings, Met, Newcomer } from "@/lib/api-types"
import { formatRefs, parseRefs } from "@/lib/bible/refs"
import { isDay } from "@/lib/manila"

type Step = "main" | "who" | "new" | "reading"

/**
 * "We met": which day, who was there, what you read. For the usual case it's all
 * filled in. There's nowhere to write what was said, and it says so.
 *
 * Nothing is saved before Save. Not about whoever else was there, either.
 */
export function WeMetSheet({
  data,
  begin,
  earlier,
  problem,
  onDraft,
  onSave,
  onInstead,
  onRemove,
  onClose,
}: {
  data: DisciplesResponse
  /** Asked once, as it opens. A refresh behind the sheet doesn't touch what's been tapped. */
  begin: () => MeetingDraft
  /** It's on file already, and something about it was wrong. As it was until now. */
  earlier: Met | null
  /** Why it couldn't be saved a moment ago. */
  problem: string | null
  /** Every time something changes, to be kept until it's saved. */
  onDraft: (draft: MeetingDraft) => void
  onSave: (draft: MeetingDraft) => void
  /** Change the one that's on file for that day, with whoever was tapped here as well. */
  onInstead: (onFile: Met, tapped: MeetingDraft | null) => void
  onRemove: () => void
  onClose: () => void
}) {
  const leader = useConsole()
  const { memberId: me } = leader
  const [start] = useState(begin)
  const [draft, setDraft] = useState(start)
  const [step, setStep] = useState<Step>("main")
  const [typed, setTyped] = useState("")
  const [error, setError] = useState(problem)
  /** Whoever was there when it opened, or came in since. They stay in the list when they're tapped off. */
  const [seen, setSeen] = useState(start.people)

  const { today, studies } = data
  const { newcomers = [], join = [] } = draft
  const lifeline = data.lifelines.find((one) => one.id === draft.lifelineId) ?? null
  const everyone = [...newcomers.map(asPerson), ...data.people]
  const listed = lifeline ? whoComes(everyone, { lifeline, earlier, there: seen, me }) : withThem(data, me, seen)
  const others = everyone.filter((person) => !listed.includes(person))
  const count = draft.people.length

  /** The day they say they met this person a second time. */
  const [twiceOn, setTwiceOn] = useState<string | null>(null)
  const onThatDay = alreadyOn(draft.day, lifeline, personIn(data, start.people[0]), me)
  const onFile = earlier || twiceOn === draft.day ? null : onThatDay
  const by = earlier && whoRecorded(earlier, data, me)
  const who = youOrThey(lifeline, me)
  const titles: Record<Step, string> = {
    main: earlier ? "Change this meeting" : "We met",
    who: "Who else was there?",
    new: "Someone new",
    reading: `What did ${who} read?`,
  }

  function set(patch: Partial<MeetingDraft>) {
    const next = { ...draft, ...patch }
    setDraft(next)
    onDraft(next)
    setError(null)
  }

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

  /** Someone else was there, on file or not yet. They're ticked, and nothing else has happened. */
  function comeIn(person: DisciplePerson, newcomer?: Newcomer) {
    const { memberId } = person
    setSeen([...seen, memberId])
    set({
      people: [...draft.people, memberId],
      ...(likelyStays(person, data) && { join: [...join, memberId] }),
      ...(newcomer && { newcomers: [...newcomers, newcomer] }),
    })
    back()
  }

  function save() {
    if (!isDay(draft.day) || draft.day > today) return setError(`Pick the day ${who} met.`)
    // A Lifeline's evening is one meeting, so this one can't move to a day that has its own.
    if (earlier && lifeline && onThatDay && onThatDay.id !== draft.id) return setError("That day is on file already. Pick another one.")
    // Whoever was tapped off again wasn't there, and is left alone.
    const wasThere = (memberId: string) => draft.people.includes(memberId)
    onSave({ ...draft, join: draft.join?.filter(wasThere), newcomers: draft.newcomers?.filter(({ id }) => wasThere(id)) })
  }

  const reading = studies.find((study) => study.id === draft.studyId)
  return (
    <Sheet
      open
      onClose={step === "main" ? onClose : back}
      title={titles[step]}
      description={
        step === "main"
          ? `${lifeline?.name ?? youAnd(listed.filter((person) => draft.people.includes(person.memberId)))}${by && by !== "You" ? `. ${by} recorded this.` : ""}`
          : undefined
      }
      footer={
        step !== "main" ? null : onFile ? (
          mayChange(onFile, leader, lifeline) && (
            <div className="space-y-3">
              <Button size="lg" className="w-full" onClick={() => onInstead(onFile, draft.people === start.people ? null : draft)}>
                {lifeline ? "Change who was there" : "Change that one"}
              </Button>
              {!lifeline && (
                <Button variant="outline" size="lg" className="w-full" onClick={() => setTwiceOn(draft.day)}>
                  We met twice that day
                </Button>
              )}
            </div>
          )
        ) : (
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
          <WhichDay value={draft.day} lifeline={lifeline} who={who} today={today} onChange={(day) => set({ day })} />
          {onFile && <OnFileAlready met={onFile} data={data} me={me} />}
          {onFile && !mayChange(onFile, leader, lifeline) && <p className="text-[0.9375rem] text-muted-foreground">Whoever leads this Lifeline can change it.</p>}
        </div>
      )}
      {step === "main" && !onFile && (
        <div className="space-y-6 pt-6">
          {(lifeline || listed.length > 1) && (
            <WhoWasThere listed={listed} draft={draft} lifeline={lifeline} earlier={earlier} me={me} onChange={set} onSomeoneElse={(from) => go("who", from)} />
          )}

          <section aria-labelledby="what-you-read">
            <h3 id="what-you-read" className="mb-2 text-[0.9375rem] font-bold">
              {titles.reading}
            </h3>
            <Chosen id="change-reading" onChange={() => go("reading", "change-reading")}>
              {reading ? <LessonLine study={reading} /> : <p className="px-1 font-extrabold">{draft.passage ?? "Nothing this time"}</p>}
            </Chosen>
          </section>

          <p className="text-[0.9375rem] text-muted-foreground">
            There&apos;s nowhere to write what {who} talked about, on purpose. That stays between {who === "you" ? "you" : "them"}.
          </p>
          {earlier && (
            <Button variant="link" size="sm" className="px-0 text-destructive" onClick={onRemove}>
              This didn&apos;t happen, remove it
            </Button>
          )}
        </div>
      )}

      {step === "who" && (
        <PickPerson
          people={others}
          suggested={others.filter((person) => lifelinesOf(data.lifelines, person.memberId).length === 0)}
          detail={(person) => lifelinesOf(data.lifelines, person.memberId)[0]?.name ?? lastHere(person.lastSeen, today)}
          onPick={(person) => comeIn(person)}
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
      {step === "new" && (
        <SomeoneNew
          lifelineId={null}
          typed={typed}
          onAdded={(newcomer) => comeIn(asPerson(newcomer), newcomer)}
          onExisting={(memberId) => {
            const person = others.find((one) => one.memberId === memberId)
            if (person) return comeIn(person)
            // In the list already, only spelled another way.
            set({ people: [...new Set([...draft.people, memberId])] })
            back()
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
            note={(study) => (lifeline ? whenRead(study.id, lifeline, { today, me }) : listed.some((person) => person.covered.includes(study.id)) ? "Read already" : null)}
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

/** What's on file for that day: the Lifeline's evening, or this leader's own time with that person. */
function alreadyOn(day: string, lifeline: LifelineWithMeetings | null, person: DisciplePerson | null, me: string): Met | null {
  if (lifeline) return lifeline.met.find((one) => one.day === day) ?? null
  const last = person?.lastOneOnOne
  return last && last.day === day && (last.ledBy === me || last.recordedBy === me) ? last : null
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
