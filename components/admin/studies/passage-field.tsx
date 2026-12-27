"use client"

import { useEffect, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { LessonPassage } from "@/components/public/study/lesson-parts"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiFailure, messageOf } from "@/lib/api-client"
import { parseRefs } from "@/lib/bible/refs"
import type { Reading } from "@/lib/studies/reading"

type Answer = { typed: string } & ({ passage: string; read: Reading["passages"] } | { problem: string; offline: boolean })

/**
 * Where to read, with its words right under the box: a wrong chapter is easy to
 * type and hard to notice. Typed any way people type it, and put in our way when
 * they leave the box.
 */
export function PassageField({
  id,
  label,
  hint,
  placeholder,
  error,
  value,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  placeholder: string
  /** What the form says about it, such as that it's empty. */
  error?: string | null
  value: string
  onChange: (value: string) => void
}) {
  const { call } = useConsole()
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [inBox, setInBox] = useState(false)
  const typed = value.trim()
  // 'Joh' and 'John 15:' aren't there yet. No need to ask the server about those.
  const readable = parseRefs(typed) !== null

  useEffect(() => {
    if (!readable) return
    let current = true
    const timer = setTimeout(async () => {
      try {
        const found = await call<{ passage: string; read: Reading["passages"] }>(`/api/admin/studies/passage?${new URLSearchParams({ ref: typed })}`)
        if (current) setAnswer({ typed, ...found })
      } catch (failure) {
        if (current) setAnswer({ typed, problem: messageOf(failure), offline: failure instanceof ApiFailure && failure.offline })
      }
    }, 350)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [typed, readable, call])

  const known = answer?.typed === typed ? answer : null
  const found = known && "read" in known ? known : null
  const problem = known && "problem" in known ? known : null
  const unreadable = typed !== "" && !readable && !inBox

  return (
    <div className="space-y-2">
      <Field
        label={label}
        hint={found ? undefined : problem?.offline ? "No signal to look it up. You can go on writing." : hint}
        error={problem && !problem.offline ? problem.problem : unreadable ? "Type it like this: John 15:1-8." : error}
      >
        <Input
          id={id}
          value={value}
          placeholder={placeholder}
          maxLength={160}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setInBox(true)}
          onBlur={() => {
            setInBox(false)
            if (found && found.passage !== value) onChange(found.passage)
          }}
        />
      </Field>
      <p role="status" className="sr-only">
        {found && `Found ${found.passage}`}
      </p>
      {found && (
        <div className="max-h-52 overflow-y-auto overscroll-contain rounded-xl bg-secondary px-3.5 py-3" tabIndex={0} role="group" aria-label={found.passage}>
          <p className="mb-1.5 text-[0.9375rem] font-extrabold">{found.passage}</p>
          <LessonPassage reading={{ passages: found.read }} textClass="space-y-3 text-[0.9375rem] leading-relaxed" />
        </div>
      )}
    </div>
  )
}
