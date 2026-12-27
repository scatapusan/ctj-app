"use client"

import Link from "next/link"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { Opening } from "@/components/public/study/opening"
import { Button } from "@/components/ui/button"
import type { StudyBrief } from "@/lib/api-types"
import { ourAddress } from "@/lib/our-address"
import { print } from "@/lib/save-file"
import { shareText } from "@/lib/share"
import { lessonForFriend, lessonPath } from "@/lib/studies/texts"
import { toast } from "@/lib/toast"

/** What people do with a lesson: lead it, pass it on, put it on paper. */
export function LessonActions({ lesson }: { lesson: Pick<StudyBrief, "slug" | "title" | "passage"> }) {
  async function share() {
    const result = await shareText(lessonForFriend(lesson, ourAddress() + lessonPath(lesson.slug)), lesson.title)
    if (result === "copied") toast.success("Copied!", { description: "Paste it in a message or a group chat." })
    if (result === "failed") toast.error("Couldn't share it here", { description: "Copy the link at the top of your browser instead." })
  }
  return (
    <div className="flex flex-wrap gap-2.5">
      {/* Whoever leads may be somewhere without signal by then. */}
      <KeepForLater path={`${lessonPath(lesson.slug)}/lead`} />
      <Button variant="outline" size="sm" asChild>
        <Link href={`${lessonPath(lesson.slug)}/lead`}>
          <Opening />
          Lead it
        </Link>
      </Button>
      <Button variant="outline" size="sm" onClick={share}>
        Share
      </Button>
      <Button variant="outline" size="sm" onClick={print}>
        Print
      </Button>
    </div>
  )
}
