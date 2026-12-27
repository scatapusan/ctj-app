"use client"

import { useEffect, useState } from "react"
import { VersePicture } from "@/components/public/study/verse-picture"
import { Button } from "@/components/ui/button"
import { asMessage, asQuote, MOST_ON_A_PICTURE } from "@/lib/bible/quote"
import { formatVerses, refsHref, stretches, type Ref } from "@/lib/bible/refs"
import type { ChapterText } from "@/lib/bible/text"
import { useCoversThePage } from "@/lib/open-sheets"
import { ourAddress } from "@/lib/our-address"
import { copyText, shareText } from "@/lib/share"
import { toast } from "@/lib/toast"
import { useBackToClose } from "@/lib/use-back-to-close"

/** What can be done with the verses someone tapped. Lies over the tab bar while it's there. */
export function ChosenBar({ here, text, chosen, onClear }: { here: Ref; text: ChapterText; chosen: number[]; onClear: () => void }) {
  const refs = stretches(here, chosen)
  const reference = formatVerses(refs)
  const parts = refs.map((ref) => ({ ...text, verses: text.verses.filter(({ n }) => n >= ref.verse! && n <= ref.toVerse!) }))
  const message = asMessage(parts, reference)
  /** What was copied last. Another verse chosen after that isn't part of it. */
  const [copied, setCopied] = useState("")

  // Its buttons are at the bottom, where messages would lie on them.
  useCoversThePage(true)
  // Android's Back lets go of the verses first, the way it does in other apps.
  useBackToClose(true, { canClose: true, onClose: onClear })
  useEffect(() => {
    // The Escape that closed the picture was only for the picture.
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && onClear()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClear])

  async function copy() {
    if (await copyText(message)) setCopied(message)
    else toast.error("Couldn't copy it", { description: "Hold the words to select them, then copy." })
  }

  async function share() {
    const result = await shareText(`${message}\n${ourAddress()}${refsHref(refs)}`)
    if (result === "copied") toast.success("Copied", { description: "Paste it in a message." })
    if (result === "failed") toast.error("Couldn't share it here", { description: "Copy it instead." })
  }

  return (
    <section
      aria-label={`${reference}, chosen`}
      className="fixed inset-x-0 bottom-0 z-[45] border-t-2 border-foreground bg-secondary pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 print:hidden"
    >
      <div className="mx-auto max-w-md px-4 lg:max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="title-md min-w-0 truncate">
            {reference}
          </p>
          <Button size="sm" variant="ghost" className="-mr-3" onClick={onClear}>
            Clear
          </Button>
        </div>
        <div className="mt-1 grid grid-cols-3 gap-2">
          <Button variant="outline" onClick={copy}>
            <span aria-live="polite">{copied === message ? "Copied" : "Copy"}</span>
          </Button>
          <Button variant="outline" onClick={share}>
            Share
          </Button>
          {asQuote(parts).length <= MOST_ON_A_PICTURE ? (
            <VersePicture key={reference} verse={reference}>
              Picture
            </VersePicture>
          ) : (
            <Button variant="outline" onClick={() => toast.info("That's too long for a picture", { description: "Choose fewer verses." })}>
              Picture
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
