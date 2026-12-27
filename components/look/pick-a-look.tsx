"use client"

import { useId, useState, useSyncExternalStore } from "react"
import { brogueSvg } from "@/components/brand/brogue"
import { treadSvg } from "@/components/brand/tread"
import { Sheet } from "@/components/ui/sheet"
import { choiceOnTheServer, choose, currentChoice, LOOKS, MODES, onChoice, type Look } from "@/lib/look"
import { cn } from "@/lib/utils"

const useChoice = () => useSyncExternalStore(onChoice, currentChoice, choiceOnTheServer)

const PRINT = { width: 160, height: 52, tile: 15 }
/** Each as it is, whichever one the page has on now. So nothing here is a token. */
const SAMPLES: Record<Look, { page: React.CSSProperties; print: string; line: string; title: React.CSSProperties; words: string; button: React.CSSProperties }> = {
  youth: {
    page: { background: "#FFFDF6", border: "2px solid #1F2B4D", borderRadius: 14 },
    print: treadSvg("tara", PRINT),
    line: "2px solid #1F2B4D",
    title: { background: "#1F2B4D", height: 9, borderRadius: 5 },
    words: "#56618A",
    button: { background: "#FFC53D", border: "2px solid #1F2B4D", borderRadius: 20, boxShadow: "2px 2px 0 #1F2B4D" },
  },
  "young-adult": {
    page: { background: "#F8FAFC", border: "1px solid #B6BFCD", borderRadius: 10 },
    print: brogueSvg("a1", PRINT),
    line: "1px solid #D6DDE6",
    title: { background: "#172036", height: 7, borderRadius: 2 },
    words: "#808A9D",
    button: { background: "#1C2B4A", borderRadius: 6 },
  },
}

function Sample({ look }: { look: Look }) {
  const { page, print, line, title, words, button } = SAMPLES[look]
  return (
    <span aria-hidden="true" className="block overflow-hidden" style={page}>
      <span className="block h-[52px] [&>svg]:block [&>svg]:size-full" style={{ borderBottom: line }} dangerouslySetInnerHTML={{ __html: print }} />
      <span className="block px-3 pb-3 pt-2.5">
        <span className="block w-3/4" style={title} />
        <span className="mt-2 block h-[3px] w-full rounded-full" style={{ background: words }} />
        <span className="mt-1.5 block h-[3px] w-3/5 rounded-full" style={{ background: words }} />
        <span className="mt-3 block h-5 w-full" style={button} />
      </span>
    </span>
  )
}

const chip = "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"

/** Two small pages to choose from, and whether it's dark. It changes at once, and only on this phone. */
export function PickALook({ className }: { className?: string }) {
  const name = useId()
  const now = useChoice()
  return (
    <div className={cn("max-w-sm space-y-4", className)}>
      <fieldset className="min-w-0">
        <legend className="sr-only">Look</legend>
        <div className="grid grid-cols-two gap-3">
          {LOOKS.map(({ look, name: words }) => (
            <label
              key={look}
              className={cn("flex cursor-pointer flex-col justify-between rounded-xl border-2 p-2.5", chip, look === now.look ? "border-foreground bg-secondary" : "border-border bg-card hover:border-foreground")}
            >
              <input type="radio" name={`${name}-look`} value={look} checked={look === now.look} onChange={() => choose({ look })} className="sr-only" />
              <Sample look={look} />
              <span className="mt-2 flex min-h-8 items-center gap-2 font-extrabold leading-tight">
                <span className="grid size-5 shrink-0 place-items-center rounded-full border-2 border-input bg-card">
                  {look === now.look && <span className="size-2.5 rounded-full bg-foreground" />}
                </span>
                {words}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="sr-only">Light or dark</legend>
        <div className="flex flex-wrap gap-2">
          {MODES.map(({ mode, name: words }) => (
            <label
              key={mode}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 px-4 text-[0.9375rem] font-extrabold",
                chip,
                mode === now.mode ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground",
              )}
            >
              <input type="radio" name={`${name}-mode`} value={mode} checked={mode === now.mode} onChange={() => choose({ mode })} className="sr-only" />
              {words}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

/** The same behind a link or a button, for where there's no room to show them. */
export function LookSheet({ children, className }: { children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={className}>
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Pick your look" description="It changes at once, and only on this phone." size="sm">
        <PickALook className="pb-1" />
      </Sheet>
    </>
  )
}
