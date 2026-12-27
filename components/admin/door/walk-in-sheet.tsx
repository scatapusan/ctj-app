"use client"

import Link from "next/link"
import { QrCode } from "@/components/admin/qr-code"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { ourAddress } from "@/lib/our-address"

/**
 * Someone at a retreat who never signed up. Their own phone comes first: the
 * leader's is signed in to everybody's details, and shouldn't be passed around
 * a queue.
 */
export function WalkInSheet({
  open,
  eventId,
  over,
  onClose,
}: {
  open: boolean
  eventId: string
  /** The retreat has ended, so its public form is shut. A leader can still add someone. */
  over: boolean
  onClose: () => void
}) {
  const onThisPhone = (
    <Button asChild variant="outline" className="mt-3 w-full">
      <Link href={`/retreat?event=${eventId}&walkin=1`}>Open the form here</Link>
    </Button>
  )
  if (over) {
    return (
      <Sheet open={open} onClose={onClose} title="Add someone who was there" size="sm">
        <p>It asks what everyone was asked, a parent&apos;s number for under 18s included, and marks them as having come.</p>
        {onThisPhone}
      </Sheet>
    )
  }
  return (
    <Sheet open={open} onClose={onClose} title="Walk-in" size="sm">
      <section>
        <h3 className="title-md">On their own phone</h3>
        <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
          They scan this and answer a few questions. Their name shows up here by itself, then you tap them in.
        </p>
        <div className="by-day mx-auto mt-4 w-full max-w-[13rem] rounded-xl border-2 border-edge bg-card p-4">
          {open && <QrCode text={`${ourAddress()}/retreat?event=${eventId}`} label="QR code for signing up" />}
        </div>
      </section>
      <section className="mt-6 border-t-2 border-muted pt-5">
        <h3 className="title-md">On this phone</h3>
        <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
          For someone without one. You&apos;re signed in here, so stay with them until they&apos;re done.
        </p>
        {onThisPhone}
      </section>
    </Sheet>
  )
}
