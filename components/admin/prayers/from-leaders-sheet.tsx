"use client"

import { useState } from "react"
import { useConsole } from "@/components/admin/console"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Sheet } from "@/components/ui/sheet"
import { messageOf } from "@/lib/api-client"
import { newId } from "@/lib/new-id"
import type { PrayerKind } from "@/lib/prayer-types"
import { problemWith, tidy } from "@/lib/prayer-words"
import { toast } from "@/lib/toast"
import { useDraft } from "@/lib/use-draft"

export type Writing = { kind: "new" } | { kind: "update"; prayerId: string; answered: boolean }

/** The surgery, the retreat, the exams. It says that it's from us, and everyone sees it at once. */
export function FromLeadersSheet({ writing, onClose, onSaved }: { writing: Writing; onClose: () => void; onSaved: () => void }) {
  const { call } = useConsole()
  const isNew = writing.kind === "new"
  const [blank] = useState(() => ({ id: newId(), kind: "ask" as PrayerKind, words: "" }))
  const { value: draft, change, clear } = useDraft(isNew ? "ctj-from-leaders" : `ctj-from-leaders-${writing.prayerId}-${writing.answered}`, blank)
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const words = tidy(draft.words)
    const wrong = problemWith(words)
    setProblem(wrong)
    if (wrong) return
    setBusy(true)
    setError(null)
    try {
      const { id, kind } = draft
      const body = isNew ? { id, kind, words } : { id, prayerId: writing.prayerId, answered: writing.answered, words }
      await call("/api/admin/prayers", { method: "POST", body })
      clear()
      toast.success("On the wall")
      onSaved()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? "From the leaders" : writing.answered ? "God answered!" : "Add an update"}
      description="It says that it's from the leaders, and everyone sees it at once."
    >
      <form onSubmit={save} className="space-y-4">
        {isNew && (
          <ChoiceGroup
            legend="What is it?"
            hideLegend
            columns={2}
            value={draft.kind}
            onChange={(kind) => change({ kind })}
            options={[
              { value: "ask", label: "To pray for" },
              { value: "thanks", label: "To thank God for" },
            ]}
          />
        )}
        <Field label="The words" error={problem} hint={isNew ? "It stays on top for a week. Ask first before you write about someone." : undefined}>
          <GrowingTextarea
            autoFocus
            value={draft.words}
            onChange={(event) => {
              change({ words: event.target.value })
              setProblem(null)
            }}
            className="min-h-32 text-lg leading-relaxed"
          />
        </Field>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy} busyLabel="Saving">
          Put it on the wall
        </Button>
      </form>
    </Sheet>
  )
}
