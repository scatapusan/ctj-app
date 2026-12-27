"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { fieldClass } from "@/components/ui/input"
import { ApiFailure, messageOf } from "@/lib/api-client"
import { justSent, type CodeSent } from "@/lib/code-sent"
import { cn } from "@/lib/utils"

const DIGITS = 6

/**
 * The six digits from the email, in one box, so that pasting and the phone's own
 * suggestion fill it at once. The sixth digit is as good as the button. The
 * button is there for when the signal wasn't.
 */
export function CodeBox({
  sent,
  label,
  busyLabel,
  onCheck,
  onSend,
  children,
}: {
  sent: CodeSent
  /** What typing it does: "Sign in". */
  label: string
  busyLabel: string
  /** Throws when it's wrong. When it's right, this is about to go away. */
  onCheck: (code: string) => Promise<void>
  onSend: () => Promise<unknown>
  /** The other ways in. */
  children?: React.ReactNode
}) {
  const id = useId()
  const box = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState("")
  const [checking, setChecking] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  /** It ran out of tries or time. Only another one will do. */
  const [spent, setSpent] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [again, setAgain] = useState(false)
  const [wait, setWait] = useState(sent.wait)
  const [readyAt, setReadyAt] = useState(() => Date.now() + sent.wait * 1000)

  // By the clock. Nothing counts down while they're in the email app.
  useEffect(() => {
    const tick = () => setWait(Math.max(0, Math.ceil((readyAt - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [readyAt])

  async function check(typed: string) {
    if (checking) return
    if (typed.length < DIGITS) {
      setWrong(`The code has ${DIGITS} digits.`)
      box.current!.focus()
      return
    }
    setChecking(true)
    setWrong(null)
    setFailed(null)
    try {
      await onCheck(typed)
    } catch (failure) {
      setChecking(false)
      const { status, code: why } = failure instanceof ApiFailure ? failure : { status: 0, code: undefined }
      if (why === "NEW_CODE") {
        setSpent(true)
        setFailed(messageOf(failure))
      } else if (status === 401) {
        // Ready to type over.
        setWrong(messageOf(failure))
        box.current?.focus()
        box.current?.select()
      } else setFailed(messageOf(failure))
    }
  }

  function typing(event: React.ChangeEvent<HTMLInputElement>) {
    if (checking) return
    const typed = event.target.value.replace(/\D/g, "").slice(0, DIGITS)
    setCode(typed)
    setWrong(null)
    if (typed.length === DIGITS && typed !== code) void check(typed)
  }

  async function send() {
    if (sending) return
    setSending(true)
    setWrong(null)
    setFailed(null)
    setAgain(false)
    try {
      await onSend()
      setCode("")
      setSpent(false)
      setAgain(true)
      setReadyAt(Date.now() + justSent(sent.email).wait * 1000)
      box.current?.focus()
    } catch (failure) {
      setFailed(messageOf(failure))
    } finally {
      setSending(false)
    }
  }

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void check(code)
      }}
    >
      <p id={`${id}-sent`} className="text-[1.0625rem] leading-snug">
        {/* All of it, because a slip in it is why no email comes. */}
        We sent a code to <strong className="break-words font-extrabold">{sent.email}</strong>. It works for 10 minutes.
      </p>
      {/* What comes up under the box is read out, even when the cursor was in it already. */}
      <div aria-live="assertive" className="space-y-1.5">
        <label htmlFor={id} className="block text-[0.9375rem] font-bold">
          6-digit code
        </label>
        <input
          ref={box}
          id={id}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="go"
          autoFocus
          data-autofocus
          value={code}
          onChange={typing}
          aria-invalid={wrong ? true : undefined}
          aria-describedby={`${id}-wrong ${id}-sent`}
          className={cn(
            fieldClass,
            "h-[72px] pl-[calc(14px+0.28em)] text-center text-[min(2.25rem,11vw)] font-black tabular-nums tracking-[0.28em]",
            code.length < DIGITS && "border-dashed",
          )}
        />
        {wrong && (
          <p id={`${id}-wrong`} className="text-sm font-bold text-destructive">
            {wrong}
          </p>
        )}
      </div>
      <FormError>{failed}</FormError>
      {spent ? (
        <Button size="xl" className="w-full" busy={sending} busyLabel="Sending" onClick={send}>
          Email me a new code
        </Button>
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p role="status" className="text-[0.9375rem] leading-snug text-muted-foreground">
              {again ? "Sent. Only the new one works now." : "Look in Spam too."}
            </p>
            <Button variant="outline" size="sm" className="tabular-nums" disabled={wait > 0} busy={sending} busyLabel="Sending" onClick={send}>
              {wait > 0 ? `Send another in ${wait}s` : "Send another"}
            </Button>
          </div>
          <Button type="submit" size="xl" className="w-full" busy={checking} busyLabel={busyLabel}>
            {label}
          </Button>
        </>
      )}
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </form>
  )
}
