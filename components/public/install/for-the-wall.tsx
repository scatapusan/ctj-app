"use client"

import { Poster } from "@/components/admin/events/poster"
import { QrCode } from "@/components/admin/qr-code"
import { EventPrint } from "@/components/brand/event-print"

/** A code for a phone's camera, on a laptop or a TV. */
export function BigCode({ link }: { link: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-foreground p-8 print:hidden">
      <EventPrint seed="ctj-marikina" width={440} height={440} tile={26} pivotAt={[0.9, 0.06]} className="absolute inset-0" />
      <div className="relative rounded-xl border-2 border-foreground bg-card p-6">
        <QrCode text={link} label={`QR code for ${link}`} />
      </div>
    </div>
  )
}

/** The same on an A4 page, for the wall at church. */
export function WallPoster({ link }: { link: string }) {
  return (
    <Poster
      content={{
        seed: "ctj-marikina",
        url: link,
        title: "Put CTJ on your phone",
        details: "The Bible, this week's lesson and what's on. Free, and no app store.",
        instruction: "Scan to get it",
        day: null,
      }}
    >
      <p>One A4 page. Whoever scans it is shown how, for the phone they have.</p>
      <p>No printer? Save the picture and send it to someone who has one.</p>
    </Poster>
  )
}
