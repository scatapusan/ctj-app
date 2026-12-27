"use client"

import { useState } from "react"
import { Button, type ButtonProps } from "@/components/ui/button"
import type { OurVersion } from "@/lib/bible/versions"
import { toast } from "@/lib/toast"

type PictureSheet = typeof import("@/components/public/study/verse-picture-sheet").PictureSheet

/**
 * A verse as a picture to share: <VersePicture verse="John 15:5" />
 *
 * Most people who see the button won't press it, so what it opens is only
 * fetched for those who do.
 */
export function VersePicture({ verse, version, children = "Make a picture", ...button }: { verse: string; version?: OurVersion } & Omit<ButtonProps, "onClick">) {
  const [Sheet, setSheet] = useState<PictureSheet | null>(null)
  const [open, setOpen] = useState(false)
  const [fetching, setFetching] = useState(false)

  async function show() {
    if (!Sheet) {
      setFetching(true)
      try {
        const { PictureSheet } = await import("@/components/public/study/verse-picture-sheet")
        setSheet(() => PictureSheet)
      } catch {
        toast.error("That didn't load", { description: "It's usually weak signal. Try again in a moment." })
        return
      } finally {
        setFetching(false)
      }
    }
    setOpen(true)
  }

  return (
    <>
      <Button variant="outline" {...button} busy={fetching} onClick={show}>
        {children}
      </Button>
      {Sheet && <Sheet verse={verse} version={version} open={open} onClose={() => setOpen(false)} />}
    </>
  )
}
