"use client"

import { useEffect, useId, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import { PassageField } from "@/components/admin/studies/passage-field"
import { QuestionsField } from "@/components/admin/studies/questions-field"
import { differences, keep, letGo, PART, readKept, toSend, toWords, type Kept, type Part, type Words } from "@/components/admin/studies/words"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { Study, StudyRow } from "@/lib/api-types"
import { momentLabel } from "@/lib/manila"
import { newId } from "@/lib/new-id"

const NEW_SERIES = "+"

/** 'the prayer', or 'the prayer and the questions'. */
const inWords = (parts: Part[]) => new Intl.ListFormat("en").format(parts.map((part) => PART[part]))

interface LessonFormProps {
  /** The lesson being changed. Leave out to write a new one. */
  study?: Study
  /** Our library, for the series there are and the next place in each. */
  studies: Pick<StudyRow, "id" | "series" | "position">[]
  /** The ready-made series. Their own lessons can go in those too. */
  seriesNames: string[]
  onClose: () => void
  onSaved: (id: string) => void
}

/**
 * Write a lesson, or change one. Render it only while it's open.
 *
 * What's typed is kept on this phone until it's saved, or until they say to leave
 * it. So a lost signal, a phone call or a closed tab costs nothing.
 */
export function LessonForm({ study, studies, seriesNames, onClose, onSaved }: LessonFormProps) {
  const { call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const formId = useId()
  const which = study?.id ?? "new"

  const fresh = (): Kept => {
    const words = toWords(study ?? null)
    return { id: study?.id ?? newId(), updatedAt: study?.updatedAt ?? null, before: words, now: words, at: new Date().toISOString() }
  }
  const [found] = useState(() => {
    const kept = readKept(which)
    // One that says what's saved already: it went through, and only the reply got lost.
    return kept && differences(toSend(kept.now), toSend(toWords(study ?? null))).length > 0 ? kept : null
  })
  const [draft, setDraft] = useState<Kept>(() => found ?? fresh())
  const [startedFrom] = useState(draft.at)
  const [carriedOn, setCarriedOn] = useState(found !== null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { now: words, before } = draft
  const sent = toSend(words)
  const changed = differences(sent, toSend(before))
  const dirty = changed.length > 0

  useEffect(() => {
    if (dirty) keep(which, draft)
    else letGo(which)
  }, [which, draft, dirty])

  const change = (patch: Partial<Words> | ((now: Words) => Partial<Words>)) =>
    setDraft((kept) => ({
      ...kept,
      now: { ...kept.now, ...(typeof patch === "function" ? patch(kept.now) : patch) },
      at: new Date().toISOString(),
    }))
  const box = (part: "title" | "bigIdea" | "opener" | "liveIt" | "prayer" | "leaderNotes") => ({
    value: words[part],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change({ [part]: event.target.value }),
  })

  async function close() {
    if (busy) return
    if (dirty) {
      const leave = await confirm({
        title: "Leave without saving?",
        body: "What you typed here will be gone.",
        confirmLabel: "Leave",
        cancelLabel: "Keep writing",
      })
      if (!leave) return
    }
    letGo(which)
    onClose()
  }

  async function startOver() {
    const sure = await confirm({
      title: study ? "Go back to the saved lesson?" : "Start with an empty page?",
      body: "What you typed here will be gone.",
      confirmLabel: study ? "Go back to it" : "Start again",
      cancelLabel: "Keep writing",
    })
    if (!sure) return
    setDraft(fresh())
    setCarriedOn(false)
    setTried(false)
    setError(null)
  }

  function done(id: string) {
    letGo(which)
    onSaved(id)
  }

  const send = (parts: Part[], updatedAt: string | null) =>
    call(`/api/admin/studies/${draft.id}`, {
      method: "PATCH",
      // Only what this leader changed. The rest may have been changed by somebody else.
      body: { ...Object.fromEntries(parts.map((part) => [part, sent[part]])), updatedAt },
    })

  /** Another leader's version was saved while this one was being written. */
  async function settle(theirs: Study): Promise<boolean> {
    const saved = toSend(toWords(theirs))
    const left = changed.filter((part) => differences(sent, saved).includes(part))
    // Everything we'd save is there already. It was ours: the reply got lost.
    if (left.length === 0) return true
    const theyChanged = differences(saved, toSend(before))
    const both = left.filter((part) => theyChanged.includes(part))
    const yes = await confirm({
      title: both.length > 0 ? `You both changed ${inWords(both)}` : "Somebody else changed this lesson too",
      body:
        both.length > 0 ? (
          <Theirs parts={both} saved={saved} />
        ) : (
          <p>They changed {inWords(theyChanged)}, and that stays. You changed {inWords(left)}. Save yours too?</p>
        ),
      confirmLabel: both.length > 0 ? "Use mine instead" : "Save mine too",
      cancelLabel: "Keep writing",
      tone: both.length > 0 ? "destructive" : "default",
    })
    if (!yes) return false
    try {
      await send(left, theirs.updatedAt)
      return true
    } catch (failure) {
      setError(messageOf(failure))
      return false
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setTried(true)
    setError(null)
    const missing = !words.title.trim() ? "title" : !words.passage.trim() ? "passage" : words.newSeries && !words.series.trim() ? "series" : null
    if (missing) return document.getElementById(`${formId}-${missing}`)?.focus()
    if (study && !dirty) return onClose()

    setBusy(true)
    try {
      if (study) await send(changed, draft.updatedAt)
      else await call("/api/admin/studies", { method: "POST", body: { id: draft.id, ...sent } })
      return done(draft.id)
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.code === "CHANGED") {
        if (await settle(failure.body!.study as Study)) return done(draft.id)
      } else if (failure instanceof ApiFailure && failure.offline) {
        setError("No signal. What you wrote is kept on this phone, so you can save it later.")
      } else if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
    }
    setBusy(false)
  }

  const allSeries = [...new Set([...seriesNames, ...studies.flatMap((one) => one.series ?? [])])]
  const nextPlace = (series: string) =>
    String(Math.max(0, ...studies.filter((one) => one.series === series && one.id !== study?.id).map((one) => one.position ?? 0)) + 1)

  return (
    <>
      <Sheet
        open
        onClose={close}
        size="lg"
        title={study ? "Edit the lesson" : "Write a lesson"}
        footer={
          <div className="space-y-2.5">
            <FormError>{error}</FormError>
            <Button type="submit" form={formId} size="lg" className="w-full" busy={busy} busyLabel="Saving">
              {study ? "Save changes" : "Save as a draft"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {!study
                ? "Only leaders see a draft. You can show it to everyone next."
                : study.published
                  ? "Everyone sees the changes right away."
                  : "It's still a draft, so only leaders will see it."}
            </p>
          </div>
        }
      >
        <form id={formId} onSubmit={save} noValidate className="space-y-5 pt-1">
          {carriedOn && (
            <p className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3.5 py-1.5 text-[0.9375rem]">
              <span>Here&apos;s what you were writing on {momentLabel(startedFrom)}.</span>
              <button type="button" onClick={startOver} className="link min-h-11 shrink-0">
                Start over
              </button>
            </p>
          )}

          <Field label="Title" error={tried && !words.title.trim() ? "Give the lesson a title." : null}>
            <Input id={`${formId}-title`} {...box("title")} maxLength={120} autoComplete="off" />
          </Field>
          <PassageField
            id={`${formId}-passage`}
            label="Passage"
            placeholder="John 15:1-11"
            hint="More than one? Put a semicolon between them."
            error={tried && !words.passage.trim() ? "Add the Bible passage." : null}
            value={words.passage}
            onChange={(passage) => change({ passage })}
          />

          <p className="border-t-2 border-muted pt-5 text-[0.9375rem] font-bold text-muted-foreground">
            The rest is up to you. Whatever you leave empty doesn&apos;t show.
          </p>

          <div className="grid gap-5 sm:grid-cols-[1fr_9rem]">
            <Field label="Series" className={words.newSeries ? "sm:col-span-2" : undefined}>
              <NativeSelect
                value={words.newSeries ? NEW_SERIES : words.series}
                onChange={(event) => {
                  const { value } = event.target
                  if (value === NEW_SERIES) change({ series: "", newSeries: true, position: "1" })
                  else change({ series: value, newSeries: false, position: value === before.series ? before.position : value && nextPlace(value) })
                }}
              >
                <option value="">None, it stands on its own</option>
                {allSeries.map((series) => (
                  <option key={series}>{series}</option>
                ))}
                <option value={NEW_SERIES}>A new series</option>
              </NativeSelect>
            </Field>
            {words.newSeries && (
              <Field label="Name of the new series" error={tried && !words.series.trim() ? "Give the series a name, or choose None." : null}>
                <Input id={`${formId}-series`} value={words.series} onChange={(event) => change({ series: event.target.value })} maxLength={80} autoComplete="off" />
              </Field>
            )}
            {(words.series || words.newSeries) && (
              <Field label="Place in it">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  value={words.position}
                  onChange={(event) => change({ position: event.target.value })}
                  className="tabular-nums"
                />
              </Field>
            )}
          </div>

          <Field label="The big idea" hint="The one thing to go home with, in a sentence.">
            <GrowingTextarea {...box("bigIdea")} maxLength={400} />
          </Field>
          <Field label="Start" hint="An easy question that everyone can answer.">
            <GrowingTextarea {...box("opener")} maxLength={500} />
          </Field>
          <QuestionsField questions={words.questions} onChange={(next) => change((now) => ({ questions: next(now.questions) }))} />
          <Field label="Live it" hint="Something small to do this week.">
            <GrowingTextarea {...box("liveIt")} maxLength={1500} />
          </Field>
          <Field label="Pray">
            <GrowingTextarea {...box("prayer")} maxLength={1500} />
          </Field>
          <PassageField
            id={`${formId}-verse`}
            label="Memory verse"
            placeholder="John 15:5"
            hint="A verse or two, to learn by heart."
            value={words.memoryVerse}
            onChange={(memoryVerse) => change({ memoryVerse })}
          />
          <Field label="For whoever is leading" hint="What to know before they start. Leave an empty line between paragraphs.">
            <GrowingTextarea {...box("leaderNotes")} maxLength={4000} />
          </Field>
        </form>
      </Sheet>
      {confirmDialog}
    </>
  )
}

/** Their version of what you both changed, to read before you decide. */
function Theirs({ parts, saved }: { parts: Part[]; saved: ReturnType<typeof toSend> }) {
  return (
    <div className="space-y-3">
      <p>Theirs is saved now. If you use yours, it takes the place of this:</p>
      {parts.map((part) => (
        <div key={part} className="max-h-40 overflow-y-auto whitespace-pre-line rounded-lg bg-secondary px-3.5 py-2.5 text-foreground">
          {[saved[part]].flat().join("\n") || "Nothing. They took it out."}
        </div>
      ))}
    </div>
  )
}
