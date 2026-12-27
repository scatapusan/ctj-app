"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { copyText, shareText } from "@/lib/share"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** A message ready to paste, shown in full so whoever sends it has read it. Nobody can paste it on paper. */
export function CopyText({ title, note, text, className }: { title: string; note?: React.ReactNode; text: string; className?: string }) {
  const [copied, setCopied] = React.useState(false)
  // Asked after mounting: the server can't know whether this phone can share.
  const [canShare, setCanShare] = React.useState(false)
  React.useEffect(() => setCanShare(typeof navigator.share === "function"), [])
  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    if (await copyText(text)) setCopied(true)
    else toast.error("Couldn't copy it", { description: "Press and hold the message to copy it yourself." })
  }

  return (
    <div className={cn("rounded-xl border-2 border-foreground bg-card p-4 print:hidden", className)}>
      <h3 className="title-md">{title}</h3>
      {note && <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>}
      <p className="mt-2.5 select-text whitespace-pre-line break-words rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] leading-relaxed">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button size="sm" variant="outline" onClick={copy}>
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </Button>
        {canShare && (
          <Button size="sm" variant="outline" onClick={() => void shareText(text)}>
            Share
          </Button>
        )}
      </div>
    </div>
  )
}
