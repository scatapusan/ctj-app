import type { Metadata } from "next"
import Link from "next/link"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <PublicShell className="flex flex-col justify-center gap-5">
      <div>
        <h1 className="title-xl">Nothing here.</h1>
        <p className="mt-2 text-muted-foreground">That page doesn&apos;t exist, or the link is an old one.</p>
      </div>
      <Button size="lg" asChild>
        <Link href="/">See what&apos;s on</Link>
      </Button>
    </PublicShell>
  )
}
