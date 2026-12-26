"use client"

import { useEffect, useRef } from "react"
import { useLeaderData } from "@/components/admin/console"
import { PassageField } from "@/components/admin/studies/passage-field"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field } from "@/components/ui/field"
import { LoadError } from "@/components/ui/load-error"
import { NativeSelect } from "@/components/ui/native-select"
import type { StudiesResponse } from "@/lib/api-types"
import { inSeries } from "@/lib/studies/series"

export interface Studying {
  what: "nothing" | "lesson" | "passage"
  /** '' until they've picked one. */
  lessonId: string
  /** The lesson's own, when it's a lesson. */
  passage: string
}

/** They said there'd be something, and haven't said what. */
export const notSaidYet = ({ what, lessonId, passage }: Studying) =>
  (what === "lesson" && !lessonId) || (what === "passage" && !passage.trim())

/** What we're studying at an event: a lesson from our library, or only a passage. */
export function StudyFields({
  id,
  value,
  tried,
  startHere,
  onChange,
}: {
  /** For the box to fill in, whichever it is. */
  id: string
  value: Studying
  /** They've pressed Save. */
  tried: boolean
  /** They opened the form for this part, so begin at it. */
  startHere: boolean
  onChange: (studying: Studying) => void
}) {
  const { data, error, reload } = useLeaderData<StudiesResponse>("/api/admin/studies")
  const { what, lessonId, passage } = value
  const missing = tried && notSaidYet(value)
  const lesson = data?.studies.find((one) => one.id === lessonId)

  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!startHere) return
    // Once the sheet around it has moved the focus to itself, or it can't give it back when it closes.
    const frame = requestAnimationFrame(() => {
      box.current!.scrollIntoView()
      box.current!.querySelector<HTMLInputElement>("input:checked")!.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [startHere])

  return (
    <div ref={box} className="scroll-mt-2 space-y-3">
      <ChoiceGroup
        legend="What are we studying?"
        value={what}
        onChange={(what) => onChange({ what, lessonId: "", passage: "" })}
        options={[
          { value: "nothing", label: "Nothing yet" },
          { value: "lesson", label: "One of our lessons" },
          { value: "passage", label: "Just a passage" },
        ]}
      />
      {what === "lesson" &&
        (error && !data ? (
          <LoadError message={error} onRetry={reload} />
        ) : (
          <Field
            label="Which lesson?"
            error={missing ? "Pick the lesson, or go back to Nothing yet." : null}
            hint={
              data?.studies.length === 0
                ? "There are none in our library yet. You can add them under Lessons."
                : lesson && !lesson.published
                  ? "It's still a draft. Until you show it, people only see the passage."
                  : undefined
            }
          >
            <NativeSelect
              id={id}
              value={lessonId}
              disabled={!data}
              onChange={(event) => {
                const picked = data?.studies.find((one) => one.id === event.target.value)
                onChange({ what, lessonId: picked?.id ?? "", passage: picked?.passage ?? "" })
              }}
            >
              <option value="">{data ? "Choose a lesson" : "Loading our lessons"}</option>
              {inSeries(data?.studies ?? []).map(({ series, lessons }) => (
                <optgroup key={series} label={series ?? "On their own"}>
                  {lessons.map(({ id, title, passage }) => (
                    <option key={id} value={id}>
                      {title} ({passage})
                    </option>
                  ))}
                </optgroup>
              ))}
            </NativeSelect>
          </Field>
        ))}
      {what === "passage" && (
        <PassageField
          id={id}
          label="Which passage?"
          placeholder="Psalm 100"
          error={missing ? "Type the passage, or go back to Nothing yet." : null}
          value={passage}
          onChange={(passage) => onChange({ what, lessonId: "", passage })}
        />
      )}
    </div>
  )
}
