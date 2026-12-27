"use client"

import { useRef, useState } from "react"
import { CodeBox } from "@/components/admin/login/code-box"
import { PinForm } from "@/components/admin/login/pin-form"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { api, messageOf } from "@/lib/api-client"
import { forgetCodeSent, justSent, type CodeSent } from "@/lib/code-sent"
import { tellOtherTabs } from "@/lib/other-tabs"
import { useSteps } from "@/lib/use-steps"
import { isEmail } from "@/lib/validate"

const ROUTE = "/api/admin/login/code"

/**
 * One page for both ways in. The email comes first, because a leader signs in
 * once in a hundred days and won't remember a PIN. Where email isn't set up,
 * there's only the PIN, and nothing here says that there could be more.
 */
export function SignIn({
  next,
  ended,
  codes,
  waiting,
}: {
  next: string
  /** They were signed in until a moment ago. */
  ended: boolean
  codes: boolean
  /** This browser asked for a code a few minutes ago, and the page was thrown away since. */
  waiting: CodeSent | null
}) {
  const { step, go, finish } = useSteps<"email" | "code" | "pin">(!codes ? "pin" : waiting ? "code" : "email")
  const [email, setEmail] = useState(waiting?.email ?? "")
  const [sent, setSent] = useState(waiting)

  // A full load: the console starts clean, and phones offer to save the PIN.
  function enter() {
    tellOtherTabs("signedIn")
    window.location.replace(next)
  }

  if (step === "code") {
    return (
      <>
        <h1 className="title-xl mb-2.5 mt-2">Check your email</h1>
        <CodeBox
          sent={sent!}
          label="Sign in"
          busyLabel="Signing in"
          onCheck={async (code) => {
            await api(ROUTE, { method: "PUT", body: { code } })
            enter()
          }}
          onSend={() => api(ROUTE, { method: "POST", body: { email: sent!.email } })}
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              forgetCodeSent()
              setSent(null)
              finish("email")
            }}
          >
            Another email
          </Button>
          <Button variant="outline" size="sm" onClick={() => go("pin")}>
            My PIN instead
          </Button>
        </CodeBox>
        <p className="mt-6 text-[0.9375rem] text-muted-foreground">
          <span className="font-bold text-foreground">No email after a few minutes?</span> We only send codes to the email we have for a
          leader. An admin can tell you which one that is.
        </p>
      </>
    )
  }

  return (
    <>
      <h1 className="title-xl mb-6 mt-2">Leader sign-in</h1>
      {ended && (
        <p className="mb-5 rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-bold">Your sign-in ended. Sign in again to carry on.</p>
      )}
      {step === "email" ? (
        <AskForCode
          email={email}
          onSent={(to) => {
            setEmail(to)
            setSent(justSent(to))
            go("code")
          }}
          onPin={(typed) => {
            setEmail(typed)
            go("pin")
          }}
        />
      ) : (
        <>
          <PinForm email={email} focus={codes} onDone={enter} />
          {codes ? (
            <Button variant="outline" className="mt-3 w-full" onClick={() => finish(sent ? "code" : "email")}>
              {sent ? "Type the code instead" : "Email me a code instead"}
            </Button>
          ) : (
            <p className="mt-7 text-[0.9375rem] text-muted-foreground">
              <span className="font-bold text-foreground">Forgot your PIN, or never had one?</span> Ask an admin to set it for you.
            </p>
          )}
        </>
      )}
      <p className="mt-7 text-[0.9375rem] text-muted-foreground">
        You stay signed in on this phone for 100 days. If you share it with someone, sign out when you&apos;re done.
      </p>
    </>
  )
}

function AskForCode({ email, onSent, onPin }: { email: string; onSent: (email: string) => void; onPin: (typed: string) => void }) {
  const box = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function send(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    // Read from the page, not from state: a phone can fill it in without React hearing about it.
    const typed = box.current!.value.trim().toLowerCase()
    setError(null)
    setProblem(isEmail(typed) ? null : typed ? "Check the email address." : "Type your email.")
    if (!isEmail(typed)) return box.current!.focus()
    setBusy(true)
    try {
      await api(ROUTE, { method: "POST", body: { email: typed } })
      onSent(typed)
    } catch (failure) {
      setError(messageOf(failure))
      setBusy(false)
    }
  }

  return (
    <form method="post" onSubmit={send} noValidate className="space-y-5">
      <Field label="Email" error={problem} hint="The one we have for you. We'll send it a code to sign in with.">
        <Input
          ref={box}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={email}
          // Back here to fix it. The first time, the keyboard would only cover the other way in.
          autoFocus={email !== ""}
        />
      </Field>
      <FormError>{error}</FormError>
      <div className="space-y-3">
        <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Sending a code">
          Email me a code
        </Button>
        <Button variant="outline" className="w-full" onClick={() => onPin(box.current!.value.trim())}>
          Use my PIN instead
        </Button>
      </div>
    </form>
  )
}
