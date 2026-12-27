"use client"

import { useState } from "react"
import { fileNameFor } from "@/components/admin/events/planning"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { saveOnTap } from "@/lib/save-file"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

/** The link to an event or a lesson, and the picture a chat shows under it. */
export function LinkCard({
  name,
  link,
  opens,
  picture,
  alt,
}: {
  /** What the picture is saved as. */
  name: string
  link: string
  /** What people find there. */
  opens: string
  /** Its address. Browsers keep it for an hour, so once what's on it has changed it needs another one. */
  picture: string
  alt: string
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")

  async function copyLink() {
    if (await copyText(link)) toast.success("Link copied")
    else toast.error("Couldn't copy it", { description: "Press and hold the link to copy it yourself." })
  }

  return (
    <div className="rounded-xl border-2 border-foreground bg-card p-4">
      <h3 className="title-md">The link</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{opens} In a chat it shows this picture.</p>
      <div className="relative mt-3 aspect-[1200/630] max-w-md overflow-hidden rounded-lg border-2 border-foreground">
        {state === "loading" && <Skeleton className="absolute inset-0 rounded-none" />}
        {state === "failed" ? (
          <p className="grid h-full place-items-center p-4 text-center text-[0.9375rem] font-bold">
            The picture didn&apos;t load. The link still works.
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={picture}
            src={picture}
            alt={alt}
            width={1200}
            height={630}
            onLoad={() => setState("ready")}
            onError={() => setState("failed")}
            className="relative block h-full w-full"
          />
        )}
      </div>
      <p className="mt-3 select-text break-all rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] leading-relaxed">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button size="sm" variant="outline" onClick={copyLink}>
          Copy link
        </Button>
        {state === "ready" && (
          <Button size="sm" variant="outline" asChild>
            <a href={picture} download={`${fileNameFor(name)}.png`} onClick={saveOnTap}>
              Save the picture
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
