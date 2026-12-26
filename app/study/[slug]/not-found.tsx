import type { Metadata } from "next"
import Link from "next/link"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Lesson not found" }

/** A lesson that was taken down, or never was. */
export default function LessonNotFound() {
  return (
    <PublicShell tab="study" action={null} className="flex flex-col justify-center gap-5">
      <div>
        <h1 className="title-xl">This lesson isn&apos;t here.</h1>
        <p className="mt-2 text-muted-foreground">It was taken down, or part of the link got lost. There&apos;s more to read, though.</p>
      </div>
      <Button size="lg" asChild>
        <Link href="/study">See what we&apos;re studying</Link>
      </Button>
    </PublicShell>
  )
}
