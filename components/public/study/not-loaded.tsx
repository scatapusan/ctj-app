import Link from "next/link"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"

/** We couldn't ask for the lesson. That isn't the same as there being none. */
export function LessonNotLoaded() {
  return (
    <PublicShell tab="study" action={null} className="flex flex-col justify-center gap-5">
      {/* So that no phone keeps this in place of the lesson: public/sw.js looks for it. */}
      <div data-not-loaded="">
        <h1 className="title-xl">We couldn&apos;t load this lesson.</h1>
        <p className="mt-2 text-muted-foreground">The link is fine. Please try again in a minute.</p>
      </div>
      <Button size="lg" asChild>
        {/* This same address, asked for afresh. */}
        <a href="">Try again</a>
      </Button>
      <Button variant="outline" size="lg" asChild>
        <Link href="/bible">Open the Bible</Link>
      </Button>
    </PublicShell>
  )
}
