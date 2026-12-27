"use client"

import Link, { useLinkStatus } from "next/link"
import { useState } from "react"
import { Sheet } from "@/components/ui/sheet"
import { goOnFromHere } from "@/lib/bible/go-on-from"
import { keep } from "@/lib/bible/on-this-phone"
import { refHref, type Ref } from "@/lib/bible/refs"
import { inVersion, isOurs, onYouVersion, versionById, VERSIONS, type PublishedVersion, type VersionId } from "@/lib/bible/versions"
import { isBack } from "@/lib/signal"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const LANGUAGES = ["English", "Tagalog"] as const

/**
 * The name of the Bible somebody is reading, and the way to the same chapter in
 * another one. `lent` are the publishers' that open here too. The rest open on
 * YouVersion, in a tab of their own.
 */
export function WhichBible({
  here,
  onThePage = true,
  version,
  lent,
  children,
  className,
}: {
  here: Ref
  /** Not on the page with all the books. There it's only where they were, and choosing one doesn't lead anywhere. */
  onThePage?: boolean
  version: VersionId
  lent: PublishedVersion[]
  children?: React.ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const now = versionById(version)
  const opensHere = ({ id }: { id: VersionId }) => isOurs(id) || lent.includes(id as PublishedVersion)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn("inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 border-button-edge bg-card px-3.5 text-[0.9375rem] font-extrabold hover:bg-secondary print:hidden", className)}
      >
        {children ?? (
          <>
            <span className="sr-only">Bible: </span>
            {now.short}
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0">
              <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </>
        )}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Which Bible?" description={!VERSIONS.every(opensHere) && "The ones with an arrow open on YouVersion."}>
        <div className="space-y-6">
          {LANGUAGES.map((language) => {
            const those = VERSIONS.filter((one) => one.language === language)
            return (
              <section key={language} aria-labelledby={`bibles-${language}`}>
                <h3 id={`bibles-${language}`} className="mb-2 text-[0.9375rem] font-bold text-muted-foreground">
                  {language}
                </h3>
                <ul className="space-y-2">
                  {[...those.filter(opensHere), ...those.filter((one) => !opensHere(one))].map((one) => (
                    <li key={one.id}>
                      {!opensHere(one) ? (
                        <Elsewhere here={here} id={one.id as PublishedVersion} />
                      ) : onThePage ? (
                        <Here here={here} id={one.id} isNow={one.id === version} onClose={() => setOpen(false)} />
                      ) : (
                        <button type="button" aria-pressed={one.id === version} onClick={() => (keep("ctj-bible-in", one.id), setOpen(false))} className={cn(row, "w-full text-left", rowNow(one.id === version))}>
                          <Dot isNow={one.id === version} />
                          <Name id={one.id} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </Sheet>
    </>
  )
}

const row = "flex min-h-[60px] items-center gap-3 rounded-xl border-2 px-3.5 py-2"

function Name({ id }: { id: VersionId }) {
  const { short, name, about } = versionById(id)
  return (
    <span className="min-w-0 flex-1">
      <span className="block break-words font-bold leading-tight">
        <span className="font-black">{short}</span> {name}
      </span>
      <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{about}</span>
    </span>
  )
}

const rowNow = (isNow: boolean) => (isNow ? "border-foreground bg-secondary" : "border-border bg-card hover:border-foreground active:bg-secondary")

/** Which one it is now. On weak signal the next one takes a while, and this says that the tap was heard. */
function Dot({ isNow, isComing }: { isNow: boolean; isComing?: boolean }) {
  return (
    <span aria-hidden="true" className={cn("grid size-[22px] shrink-0 place-items-center rounded-full border-2 border-input bg-card", isComing && "animate-spin border-[3px] border-t-transparent")}>
      {isNow && <span className="chosen-dot" />}
    </span>
  )
}
/** Inside the link, because only there does Next say that its page is on the way. */
function DotInALink({ isNow, isComing }: { isNow: boolean; isComing: boolean }) {
  const { pending } = useLinkStatus()
  return <Dot isNow={isNow} isComing={isComing || pending} />
}

function Here({ here, id, isNow, onClose }: { here: Ref; id: VersionId; isNow: boolean; onClose: () => void }) {
  // The verses that a link marked stay marked.
  const marks = window.location.search
  const path = inVersion(refHref(here), id)
  const [isLooking, setIsLooking] = useState(false)

  /** This is that one's address already, and there was no signal, so the page shows another. To the router there's nowhere to go. */
  async function lookAgain() {
    setIsLooking(true)
    if (await isBack()) return window.location.reload()
    setIsLooking(false)
    toast.info("No signal", { description: `The ${versionById(id).short} opens when it's back.` })
  }

  return (
    <Link
      href={`${path}${marks}`}
      prefetch={false}
      // They go on where they are, and not at verse 1.
      scroll={false}
      data-only-this
      aria-current={isNow ? "true" : undefined}
      onClick={(event) => {
        keep("ctj-bible-in", id)
        if (!isNow) goOnFromHere(path)
        if (!isNow && path !== window.location.pathname) return
        event.preventDefault()
        if (isNow) onClose()
        else void lookAgain()
      }}
      className={cn(row, rowNow(isNow))}
    >
      <DotInALink isNow={isNow} isComing={isLooking} />
      <Name id={id} />
    </Link>
  )
}

function Elsewhere({ here, id }: { here: Ref; id: PublishedVersion }) {
  return (
    <a
      href={onYouVersion(here, id)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(row, "border-dashed border-border hover:border-foreground active:bg-secondary")}
    >
      <Name id={id} />
      <svg viewBox="0 0 16 16" className="mr-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true">
        <path d="M6 3H3v10h10v-3M9 2.5h4.5V7M13 3L7.5 8.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">(opens another site)</span>
    </a>
  )
}
