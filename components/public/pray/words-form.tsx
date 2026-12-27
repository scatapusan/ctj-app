"use client"

import { useEffect, useId, useRef, useState } from "react"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import { GetHelp } from "@/components/public/pray/get-help"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { messageOf } from "@/lib/api-client"
import { letters, MOST_LETTERS, MOST_LETTERS_TO_LEADERS, problemWith, saysHowToReachThem, tidy } from "@/lib/prayer-words"
import { soundsSerious } from "@/lib/sounds-serious"
import { useBackToClose } from "@/lib/use-back-to-close"

/** From here on it says how much room is left. */
const NEARLY_FULL = 100

/** The help is a step for Back, so that going back finds what they wrote. It isn't in the address: nobody needs to know from there. */
export const isHelping = () => window.history.state?.help === true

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
  beforeSerious,
  seriousOnWall = false,
  onlyLeaders = false,
  children,
  after,
}: {
  /** The page's heading, when the box has a page to itself. */
  title?: React.ReactNode
  label: string
  placeholder?: string
  words: string
  onWords: (words: string) => void
  /** Throws when it couldn't be sent. */
  onSend: (words: string, serious: boolean) => Promise<void>
  /** What to choose again before something serious goes out. */
  beforeSerious?: React.ReactNode
  /** They chose the wall for it all the same. */
  seriousOnWall?: boolean
  /** Nobody else will see it, so there's room for the whole story, and for a way to reach them. */
  onlyLeaders?: boolean
  /** What else they choose. */
  children?: React.ReactNode
  /** Under the button. */
  after?: React.ReactNode
}) {
  const id = useId()
  const helpHeading = useRef<HTMLHeadingElement>(null)
  const [helping, setHelping] = useState(false)
  /** What's in the way, and for whom it was meant by then. The leaders may have more, so once it's only for them that isn't true anymore. */
  const [found, setFound] = useState<{ problem: string; onlyLeaders: boolean } | null>(null)
  const problem = found?.onlyLeaders === onlyLeaders ? found.problem : null
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Only looked at when it matters: near the end.
  const roomier = onlyLeaders || (words.length > MOST_LETTERS - NEARLY_FULL && soundsSerious(words))
  const left = (roomier ? MOST_LETTERS_TO_LEADERS : MOST_LETTERS) - words.length
  /** What keeps something serious from going where they want it to go. */
  const stopped = helping ? problemWith(tidy(words), { toLeaders: !seriousOnWall }) : null

  function help() {
    window.history.pushState({ ...window.history.state, help: true }, "")
    setHelping(true)
  }
  useEffect(() => {
    // The phone loaded this page again: it's at the words, whatever step it was at.
    if (isHelping()) window.history.replaceState({ ...window.history.state, help: undefined }, "")
    const back = () => {
      if (isHelping()) return
      setHelping(false)
      setError(null)
    }
    window.addEventListener("popstate", back)
    return () => window.removeEventListener("popstate", back)
  }, [])
  const backToWords = () => window.history.back()
  useBackToClose(helping, { canClose: true, onClose: backToWords })
  useEffect(() => helpHeading.current?.focus(), [helping])

  async function send() {
    setBusy(true)
    setError(null)
    try {
      await onSend(tidy(words), soundsSerious(words))
      // It's sent, so there's nothing to go back to.
      if (isHelping()) window.history.back()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    // Where to get help comes first, whatever else is in it.
    if (soundsSerious(words)) return help()
    const wrong = problemWith(tidy(words), { toLeaders: onlyLeaders })
    setFound(wrong ? { problem: wrong, onlyLeaders } : null)
    if (wrong) document.getElementById(id)?.focus()
    else void send()
  }

  const failed = error && (
    <FormError>
      {error} What you wrote is still here.{helping && " Please don't wait for it. Go to a leader now, or call one of the numbers above."}
    </FormError>
  )

  if (helping) {
    const Heading = title ? "h1" : "h3"
    return (
      <div className="space-y-5">
        <Heading ref={helpHeading} tabIndex={-1} className="title-xl outline-none">
          Before you send it
        </Heading>
        <GetHelp words={words}>
          <p>
            Thank you for writing this.{" "}
            {saysHowToReachThem(words) && !seriousOnWall
              ? "You left a way to reach you. Only our leaders will see it, so one of them can."
              : "Nobody can see who you are here, so nobody can come and find you."}
          </p>
        </GetHelp>
        {beforeSerious}
        {stopped ? <FormError>{seriousOnWall ? `${stopped.split(". ")[0]}. Or take it off the wall, and it can go to the leaders as it is.` : stopped}</FormError> : failed}
        <div className="space-y-2.5">
          <Button size="xl" className="w-full" busy={busy} busyLabel="Sending" disabled={stopped !== null} onClick={send}>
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
        <label htmlFor={id} className={title ? "sr-only" : "mb-1.5 block text-[0.9375rem] font-bold"}>
          {label}
        </label>
        <GrowingTextarea
          id={id}
          autoFocus
          value={words}
          onChange={(event) => {
            onWords(event.target.value)
            setFound(null)
          }}
          placeholder={placeholder}
          aria-invalid={problem ? true : undefined}
          aria-describedby={`${id}-about`}
          className="min-h-40 text-lg leading-relaxed"
        />
        <div id={`${id}-about`} className="mt-1.5 space-y-1 text-[0.9375rem]">
          {problem && <p className="font-bold text-destructive">{problem}</p>}
          {left < NEARLY_FULL && !problem && (
            <p className="font-bold tabular-nums">{left < 0 ? `${letters(-left)} too many` : `${letters(left)} left`}</p>
          )}
          <p className="text-muted-foreground">Please leave out other people&apos;s names.</p>
        </div>
      </div>
      {children}
      {failed}
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Sending">
        Send
      </Button>
      {after}
    </form>
  )
}
