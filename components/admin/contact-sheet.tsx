"use client"

import { useEffect, useState } from "react"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import type { ContactResponse } from "@/lib/api-types"
import { messageOf } from "@/lib/api-client"
import { MANILA } from "@/lib/manila"
import { dialable } from "@/lib/mobile"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

export type ContactReason = "welcome" | "missed" | "birthday"

/** After nine at night, or before eight, in Marikina. */
function isLate(now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: MANILA, hour: "numeric", hourCycle: "h23" }).format(now))
  return hour >= 21 || hour < 8
}

/**
 * Reaching out to one person, from the leader's own phone.
 *
 * The server decides who that is: the person themselves, or, for anyone under
 * 18 or with no birthday on file, their parent or guardian. It asks for a PIN,
 * looks up one person at a time, and the app sends nothing by itself.
 */
export function ContactSheet({
  person,
  about,
  onClose,
  onReached,
}: {
  /** Null keeps it closed. */
  person: { memberId: string; name: string } | null
  about: ContactReason
  onClose: () => void
  /** They tapped Text or Copy: a chance to record "messaged". */
  onReached?: () => void
}) {
  const { call } = useConsole()
  const [contact, setContact] = useState<ContactResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const memberId = person?.memberId

  useEffect(() => {
    if (!memberId) return
    let current = true
    setContact(null)
    setError(null)
    call<ContactResponse>(`/api/admin/follow-ups/contact?memberId=${memberId}&about=${about}`)
      .then((next) => current && setContact(next))
      .catch((failure) => {
        if (!current) return
        // They closed the PIN box, so they've changed their mind about this too.
        if (failure instanceof PinDeclined) onClose()
        else setError(messageOf(failure))
      })
    return () => {
      current = false
    }
    // `onClose` is usually written inline; it must not restart the lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId, about, attempt, call])

  const number = dialable(contact?.number)
  const guardian = contact?.who === "guardian"

  async function copy() {
    if (await copyText(contact!.message)) {
      toast.success("Message copied")
      onReached?.()
    } else toast.error("Couldn't copy it", { description: "Press and hold the message to copy it yourself." })
  }

  return (
    <Sheet
      open={person !== null}
      onClose={onClose}
      title={guardian ? `Message ${person?.name}'s parent or guardian` : `Message ${person?.name ?? ""}`}
      size="sm"
    >
      {error ? (
        <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !contact ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Loading</span>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-28" />
          <Skeleton className="h-12" />
        </div>
      ) : contact.missingGuardian ? (
        <div className="space-y-3">
          <p>
            There&apos;s no parent or guardian on file for {person?.name}, and they&apos;re under 18 or have no birthday saved.
          </p>
          <p className="font-bold">Say hello in person next time, with another leader, and ask who we can contact.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {guardian && (
            <p className="rounded-lg bg-secondary px-3.5 py-3 text-[15px]">
              {person?.name} is under 18 or has no birthday on file, so messages go to a parent or guardian. Ask{" "}
              {person?.name} first if that&apos;s okay.
            </p>
          )}
          <div>
            <p className="text-sm font-bold text-muted-foreground">{guardian ? "Parent or guardian" : "Their number"}</p>
            <p className="text-lg font-extrabold">
              {guardian && contact.name ? `${contact.name}, ` : ""}
              <span className="tabular-nums">{contact.number ?? "no number on file"}</span>
            </p>
          </div>
          <p className="select-text rounded-lg border-2 border-border bg-card px-3.5 py-3 text-[15px] leading-relaxed">{contact.message}</p>
          {isLate() && <p className="text-[15px] font-bold">It&apos;s late. Better to send this after 8 in the morning.</p>}
          <div className="grid grid-cols-2 gap-2.5">
            {number && (
              <Button asChild className="col-span-2">
                <a href={`sms:${number}?&body=${encodeURIComponent(contact.message)}`} onClick={() => onReached?.()}>
                  Open in Messages
                </a>
              </Button>
            )}
            <Button variant="outline" onClick={copy} className={number ? undefined : "col-span-2"}>
              Copy
            </Button>
            {number && (
              <Button variant="outline" asChild>
                <a href={`tel:${number}`}>Call</a>
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">It opens on your phone for you to read and change. The app doesn&apos;t send anything.</p>
        </div>
      )}
    </Sheet>
  )
}
