"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"

/** A page that broke, usually because a file never arrived on weak signal. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div>
        <h1 className="title-xl">Naku, that didn&apos;t load.</h1>
        <p className="mt-2 text-muted-foreground">
          It&apos;s usually weak signal. Nothing you already saved is lost.
        </p>
      </div>
      <Button size="lg" onClick={() => (error.name === "ChunkLoadError" ? window.location.reload() : reset())}>
        Try again
      </Button>
      <Button variant="ghost" asChild>
        {/* A full page load on purpose: whatever broke should not come along. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">Go to the home page</a>
      </Button>
    </main>
  )
}
