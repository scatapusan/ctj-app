"use client"

import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

export interface SignIn {
  name: string
  /** Null when they keep the PIN they already have. */
  pin: string | null
  /** For a leader: the email they sign in with. */
  email: string | null
  /** Leaders sign in with a code here, and right now no email goes out. */
  noCodes?: boolean
}

/**
 * The one time a new PIN is ever shown. Tapping outside, Escape and the phone's
 * Back button all leave it open: only the button at the bottom puts it away.
 */
export function NewPinSheet({ signIn, onDone }: { signIn: SignIn | null; onDone: () => void }) {
  const open = signIn !== null
  const leaving = useRef(false)

  useEffect(() => {
    if (!open) return
    leaving.current = false
    // Back takes away this extra step, not the page. Then we put it back.
    const stay = () => {
      if (!leaving.current) window.history.pushState(null, "")
    }
    window.history.pushState(null, "")
    window.addEventListener("popstate", stay)
    return () => window.removeEventListener("popstate", stay)
  }, [open])

  function done() {
    leaving.current = true
    window.history.back()
    onDone()
  }

  async function copy(pin: string) {
    if (await copyText(pin)) toast.success("PIN copied")
    else toast.error("Couldn't copy it", { description: "Press and hold the PIN to copy it yourself." })
  }

  return (
    <Sheet
      open={open}
      onClose={done}
      dismissible={false}
      size="sm"
      title={signIn?.pin ? `${signIn.name}'s new PIN` : `${signIn?.name} can sign in now`}
    >
      {signIn && (
        <div className="space-y-4">
          {signIn.pin ? (
            <>
              <p className="select-all rounded-xl border-2 border-foreground bg-secondary py-5 pl-[0.12em] text-center text-5xl font-black tabular-nums tracking-[0.12em]">
                {signIn.pin}
              </p>
              <p className="font-bold">Give it to them yourself. It won&apos;t be shown again.</p>
            </>
          ) : (
            <p className="font-bold">They keep the PIN they already have.</p>
          )}
          {signIn.noCodes && (
            <p className="rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem]">
              Our emails aren&apos;t going out right now, so no code would reach them. To see what&apos;s wrong, open Admin tools and send a test.
            </p>
          )}
          {signIn.email && (
            <p className="break-words text-[0.9375rem] text-muted-foreground">
              They sign in from Leaders on the home page, with {signIn.email}
              {signIn.noCodes && ". There they tap Use my PIN instead"}.
            </p>
          )}
          <div className="space-y-2.5">
            {signIn.pin && (
              <Button className="w-full" onClick={() => void copy(signIn.pin!)}>
                Copy PIN
              </Button>
            )}
            <Button variant="outline" className="w-full" onClick={done}>
              {signIn.pin ? "I have it, close this" : "Done"}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
