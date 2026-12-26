"use client"

import { useEffect, useId, useRef, useState } from "react"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import { GetHelp } from "@/components/public/pray/get-help"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { messageOf } from "@/lib/api-client"
import { MOST_LETTERS, problemWith, soundsSerious, tidy } from "@/lib/prayer-words"
import { useBackToClose } from "@/lib/use-back-to-close"

/** From here on it says how much room is left. */
const NEARLY_FULL = 100

/**
 * One box, and what comes between writing and sending: words that sound serious
 * bring up where to get help first. It never stops anyone. It can still be sent.
 */
export function WordsForm({
  title,
  label,
  placeholder,
  words,
  onWords,
  onSend,
  children,
}: {
  /** The page's heading, when the box has a page to itself. */
  title?: React.ReactNode
  label: string
  placeholder?: string
  words: string
  onWords: (words: string) => void
  /** Throws when it couldn't be sent. */
  onSend: (words: string, serious: boolean) => Promise<void>
  /** What else they choose. */
  children?: React.ReactNode
}) {
  const id = useId()
  const helpHeading = useRef<HTMLHeadingElement>(null)
  const [helping, setHelping] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const left = MOST_LETTERS - words.length

  function backToWords() {
    setHelping(false)
    setError(null)
  }
  useBackToClose(helping, { canClose: true, onClose: backToWords })
  useEffect(() => helpHeading.current?.focus(), [helping])

  async function send() {
    setBusy(true)
    setError(null)
    try {
      await onSend(tidy(words), soundsSerious(words))
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const wrong = problemWith(tidy(words))
    setProblem(wrong)
    if (wrong) document.getElementById(id)?.focus()
    else if (soundsSerious(words)) setHelping(true)
    else void send()
  }

  const failed = error && (
    <FormError>
      {error} What you wrote is still here.
    </FormError>
  )

  if (helping) {
    const Heading = title ? "h1" : "h3"
    return (
      <div className="space-y-5">
        <Heading ref={helpHeading} tabIndex={-1} className="title-xl outline-none">
          Before you send it
        </Heading>
        <GetHelp>
          <p>Thank you for writing this. Nobody can see who you are here, so nobody can come and find you.</p>
        </GetHelp>
        {failed}
        <div className="space-y-2.5">
          <Button size="xl" className="w-full" busy={busy} busyLabel="Sending" onClick={send}>
            Send it to the leaders too
          </Button>
          <Button variant="ghost" className="w-full" disabled={busy} onClick={backToWords}>
            Back to what I wrote
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {title}
      <div>
        <label htmlFor={id} className={title ? "sr-only" : "mb-1.5 block text-[15px] font-bold"}>
          {label}
        </label>
        <GrowingTextarea
          id={id}
          autoFocus
          value={words}
          onChange={(event) => {
            onWords(event.target.value)
            setProblem(null)
          }}
          placeholder={placeholder}
          aria-invalid={problem ? true : undefined}
          aria-describedby={`${id}-about`}
          className="min-h-40 text-lg leading-relaxed"
        />
        <div id={`${id}-about`} className="mt-1.5 space-y-1 text-[15px]">
          {problem && <p className="font-bold text-destructive">{problem}</p>}
          {left < NEARLY_FULL && !problem && (
            <p className="font-bold tabular-nums">{left < 0 ? `${-left} letters too many` : `${left} letters left`}</p>
          )}
          <p className="text-muted-foreground">Please leave out other people&apos;s names.</p>
        </div>
      </div>
      {children}
      {failed}
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Sending">
        Send
      </Button>
    </form>
  )
}
