"use client"

import { useEffect, useRef, useState } from "react"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import { question, splitQuestions, type Words } from "@/components/admin/studies/words"
import { Button } from "@/components/ui/button"
import { toast } from "@/lib/toast"

type Questions = Words["questions"]

const ICON = {
  up: "M3 10.5l5-5 5 5",
  down: "M3 5.5l5 5 5-5",
  remove: "M3.5 3.5l9 9M12.5 3.5l-9 9",
}

/** The questions, in order. Write them one by one, or paste them all at once. */
export function QuestionsField({ questions, onChange }: { questions: Questions; onChange: (change: (now: Questions) => Questions) => void }) {
  // The box or button to go to once the new order is on the page.
  const goTo = useRef<string[]>([])
  const [moved, setMoved] = useState("")
  useEffect(() => {
    const ids = goTo.current
    goTo.current = []
    for (const id of ids) {
      const target = document.getElementById(id) as HTMLButtonElement | null
      if (target && !target.disabled) return target.focus()
    }
  })

  function write(at: number, text: string) {
    if (!text.includes("\n")) return onChange((now) => now.map((one, i) => (i === at ? { ...one, text } : one)))
    const [first, ...more] = splitQuestions(text)
    const added = more.map(question)
    onChange((now) => [...now.slice(0, at), { ...now[at], text: first }, ...added, ...now.slice(at + 1)])
    if (added.length > 0) goTo.current = [`question-${added.at(-1)!.id}`]
  }

  function move(at: number, by: 1 | -1) {
    const { id } = questions[at]
    // At the end of the list that button is off, so the other one.
    goTo.current = by < 0 ? [`up-${id}`, `down-${id}`] : [`down-${id}`, `up-${id}`]
    setMoved(`Now question ${at + by + 1}`)
    onChange((now) => {
      const next = [...now]
      ;[next[at], next[at + by]] = [next[at + by], next[at]]
      return next
    })
  }

  function remove(at: number) {
    const gone = questions[at]
    const beside = questions[at + 1] ?? questions[at - 1]
    goTo.current = [beside ? `question-${beside.id}` : "add-question"]
    onChange((now) => now.filter((one) => one.id !== gone.id))
    if (!gone.text.trim()) return
    toast.info("Question removed", {
      action: { label: "Undo", onClick: () => onChange((now) => [...now.slice(0, at), gone, ...now.slice(at)]) },
    })
  }

  const iconButton = (what: keyof typeof ICON, at: number, label: string, onClick: () => void, disabled = false) => (
    <Button id={`${what}-${questions[at].id}`} variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
        <path d={ICON[what]} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Button>
  )

  return (
    <fieldset className="min-w-0">
      <legend className="text-[0.9375rem] font-bold">Talk about it</legend>
      <p className="mt-0.5 text-sm text-muted-foreground">Five or six are plenty. You can paste them all at once, each on its own line.</p>
      <p role="status" className="sr-only">
        {moved}
      </p>
      <ol className="mt-2 space-y-3">
        {questions.map(({ id, text }, i) => (
          <li key={id}>
            <div className="flex items-center">
              <label htmlFor={`question-${id}`} className="mr-auto text-sm font-bold text-muted-foreground">
                Question {i + 1}
              </label>
              {iconButton("up", i, `Move question ${i + 1} up`, () => move(i, -1), i === 0)}
              {iconButton("down", i, `Move question ${i + 1} down`, () => move(i, 1), i === questions.length - 1)}
              {iconButton("remove", i, `Remove question ${i + 1}`, () => remove(i))}
            </div>
            <GrowingTextarea id={`question-${id}`} value={text} onChange={(event) => write(i, event.target.value)} />
          </li>
        ))}
      </ol>
      <Button
        id="add-question"
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => {
          const added = question()
          goTo.current = [`question-${added.id}`]
          onChange((now) => [...now, added])
        }}
      >
        Add a question
      </Button>
    </fieldset>
  )
}
