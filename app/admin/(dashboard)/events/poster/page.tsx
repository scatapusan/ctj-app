import type { Metadata } from "next"
import { Poster } from "@/components/admin/events/poster"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { PageHeader } from "@/components/admin/shell"

export const metadata: Metadata = { title: "Door poster" }

/** One poster for good: its code opens whatever is on that day. */
export default async function DoorPosterPage() {
  const origin = await publicOrigin()
  return (
    <>
      <PageHeader title="Door poster" back={{ href: "/admin/events", label: "Events" }} />
      <Poster
        content={{
          seed: "ctj-marikina",
          // Whoever scans it is at church, also when the doors haven't opened yet.
          url: `${origin}/attend?here=1`,
          title: "Check in here",
          details: "For every fellowship. This QR code never changes.",
          instruction: "Scan to check in",
          day: null,
        }}
      >
        <p>Print it once and leave it at the door. The code opens whatever event is on that day, so it never goes out of date.</p>
        <p>Retreats have a poster of their own, on the retreat&apos;s page.</p>
        <p>One A4 page. No printer? Save the picture and send it to someone who has one.</p>
      </Poster>
    </>
  )
}
