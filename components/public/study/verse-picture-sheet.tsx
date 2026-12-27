"use client"

import { useRef, useState } from "react"
import { isIPhoneApp } from "@/components/public/install/this-phone"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Sheet } from "@/components/ui/sheet"
import { FIRST, type OurVersion } from "@/lib/bible/versions"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const LOOKS = 5
const SHAPES = [
  { value: "story", label: "Story" },
  { value: "square", label: "Post" },
] as const
type Shape = (typeof SHAPES)[number]["value"]

/** Messenger, Facebook and Instagram open links in a browser of their own, which can't share a file or save one. */
const INSIDE_AN_APP = /FBAN|FBAV|FB_IAB|Instagram/

const fileName = (verse: string) => `${verse.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`

async function fetchFile(address: string, verse: string): Promise<File> {
  const response = await fetch(address)
  return new File([await response.blob()], fileName(verse), { type: "image/png" })
}

export function PictureSheet({ verse, version = FIRST, open, onClose }: { verse: string; version?: OurVersion; open: boolean; onClose: () => void }) {
  const [shape, setShape] = useState<Shape>("story")
  // Each verse starts with its own color, and always the same one.
  const [look, setLook] = useState(() => [...verse].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % LOOKS)
  const [tries, setTries] = useState(0)
  const [answer, setAnswer] = useState<{ to: string; ok: boolean } | null>(null)
  const file = useRef<Promise<File> | null>(null)

  const address = `/verse?${new URLSearchParams({ ref: verse, shape, look: String(look), ...(version !== FIRST && { in: version }) })}`
  const asked = `${address} ${tries}`
  const state = answer?.to !== asked ? "loading" : answer.ok ? "ready" : "failed"
  const [phone] = useState(() => ({
    insideAnApp: INSIDE_AN_APP.test(navigator.userAgent),
    canShare: Boolean(navigator.canShare?.({ files: [new File([], "a.png", { type: "image/png" })] })),
    // There it would open in place of the app, with no way back.
    canSave: !isIPhoneApp(),
  }))

  function loaded() {
    setAnswer({ to: asked, ok: true })
    // The phone has it by now, so this costs nothing. Sharing has to begin the
    // moment they tap: iPhones refuse when there's a wait in between.
    file.current = fetchFile(address, verse)
    file.current.catch(() => {})
  }

  async function share() {
    try {
      await navigator.share({ files: [await file.current!] })
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
      toast.error("Couldn't share it here", { description: "Save the picture, then share it from your photos." })
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={verse}
      size="sm"
      footer={
        phone.insideAnApp ? (
          <p className="text-center font-bold">Press and hold the picture to save it.</p>
        ) : (
          <div className="flex gap-3">
            {phone.canShare && (
              <Button size="lg" className="flex-1" disabled={state !== "ready"} onClick={share}>
                {phone.canSave ? "Share" : "Save or share"}
              </Button>
            )}
            {!phone.canSave ? null : state === "ready" ? (
              <Button size="lg" variant={phone.canShare ? "outline" : "default"} className="flex-1" asChild>
                <a href={address} download={fileName(verse)}>
                  Save
                </a>
              </Button>
            ) : (
              <Button size="lg" variant={phone.canShare ? "outline" : "default"} className="flex-1" disabled>
                Save
              </Button>
            )}
          </div>
        )
      }
    >
      {/* As tall for a post as for a story, so the buttons below stay where they are. */}
      <div className="flex h-[min(50vh,27rem)] items-center justify-center">
        <div
          className={cn(
            "relative overflow-hidden rounded-xl border-2 border-edge bg-secondary",
            shape === "story" ? "aspect-[9/16] h-full" : "aspect-square w-full max-w-[min(50vh,27rem)]",
          )}
        >
          {state === "failed" ? (
            <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
              <p className="font-bold">We couldn&apos;t make the picture. Check your signal.</p>
              <Button size="sm" variant="outline" onClick={() => setTries(tries + 1)}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              {state === "loading" && (
                <p role="status" className="skeleton flex h-full items-center justify-center px-4 text-center font-bold">
                  Making your picture
                </p>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={asked}
                src={address}
                alt={`${verse}, as a picture`}
                onLoad={loaded}
                onError={() => setAnswer({ to: asked, ok: false })}
                className={cn("absolute inset-0 size-full", state === "loading" && "invisible")}
              />
            </>
          )}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <FilterChips label="Shape" value={shape} onChange={setShape} options={[...SHAPES]} className="-ml-1 px-1" />
        <Button size="sm" variant="outline" onClick={() => setLook((look + 1) % LOOKS)}>
          Another look
        </Button>
      </div>
    </Sheet>
  )
}
