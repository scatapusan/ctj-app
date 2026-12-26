"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { EventPrint } from "@/components/brand/event-print"
import { SomethingSerious } from "@/components/public/study/something-serious"
import { StepLace } from "@/components/public/study/step-lace"
import { StillLoading } from "@/components/public/still-loading"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { Study } from "@/lib/api-types"
import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"
import { useWakeLock } from "@/lib/use-wake-lock"
import { cn } from "@/lib/utils"

type Step =
  | { kind: "before" }
  | { kind: "read" }
  | { kind: "done" }
  | { kind: "start" | "question" | "live" | "pray"; title: string; text: string; hint?: string }

function stepsOf({ opener, questions, liveIt, prayer }: Study): Step[] {
  return [
    { kind: "before" },
    ...(opener ? [{ kind: "start" as const, title: "Start", text: opener, hint: "An easy one, to get everyone talking." }] : []),
    { kind: "read" },
    ...questions.map((text, i) => ({ kind: "question" as const, title: `Question ${i + 1} of ${questions.length}`, text })),
    ...(liveIt ? [{ kind: "live" as const, title: "Live it", text: liveIt, hint: "Something to do this week." }] : []),
    ...(prayer ? [{ kind: "pray" as const, title: "Pray", text: prayer, hint: "Or pray in your own words." }] : []),
    { kind: "done" },
  ]
}

/** So that you know where you are without reading: white for the Bible, cream for doing, dark for praying. */
const SURFACE: Partial<Record<Step["kind"], string>> = {
  read: "bg-card",
  live: "bg-secondary",
  pray: "on-ink bg-foreground text-background",
}

/** As big as fits. It's read out at arm's length, or from a laptop across the room. */
function sizeFor({ length }: string): string {
  if (length <= 75) return "text-[clamp(2.5rem,5.6vw,4.5rem)] leading-[1.12]"
  if (length <= 150) return "text-[clamp(2rem,4.6vw,3.75rem)] leading-[1.18]"
  if (length <= 300) return "text-[clamp(1.5rem,3.4vw,2.75rem)] leading-[1.3]"
  return "text-[clamp(1.25rem,2.4vw,2rem)] leading-[1.4]"
}

/**
 * For whoever is holding the phone, perhaps for the first time: one thing at a
 * time, big enough to read out, and the screen stays on.
 *
 * The step is in the address (?at=), so the phone's Back goes one step back, and
 * a phone that dropped the page while they were in Messenger opens it again at
 * the question they were on.
 */
export function LeadIt({
  lesson,
  verse,
  scripture,
  scriptureBig,
  elsewhere,
  notes,
}: {
  lesson: Study
  verse: { verse: string; text: string } | null
  /** The passage, for the sheet and in large type for reading out. Made on the server, where the Bible is. */
  scripture: React.ReactNode
  scriptureBig: React.ReactNode
  elsewhere: React.ReactNode
  notes: React.ReactNode
}) {
  const router = useRouter()
  const params = useSearchParams()
  const steps = stepsOf(lesson)
  const last = steps.length - 1
  const at = Math.min(Math.max(Math.trunc(Number(params.get("at"))) || 0, 0), last)
  const step = steps[at]
  const [sheet, setSheet] = useState<"passage" | "notes" | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useWakeLock()

  // The second half of a double tap mustn't skip a question. Any slower, and they're looking ahead.
  const movedAt = useRef(-Infinity)
  function tooSoon() {
    const now = performance.now()
    if (now - movedAt.current < 400) return true
    movedAt.current = now
    return false
  }

  // Our own steps behind this one, kept with it by the browser, through a reload too.
  const behind = () => (window.history.state as { lead?: number } | null)?.lead ?? 0
  function next() {
    if (at === last || tooSoon()) return
    window.history.pushState({ lead: behind() + 1 }, "", `?at=${at + 1}`)
  }
  function back() {
    if (at === 0 || tooSoon()) return
    if (behind() > 0) window.history.back()
    else window.history.replaceState(null, "", `?at=${at - 1}`)
  }

  // Back past all of them, to the page this was opened from. If it was opened by
  // itself there's nothing there, we're still here a moment later, and it's the lesson.
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  function close() {
    if (tooSoon()) return
    window.history.go(-behind() - 1)
    leaving.current = setTimeout(() => router.replace(`/study/${lesson.slug}`), 500)
  }

  const shown = useRef(at)
  useEffect(() => {
    if (shown.current === at) return
    shown.current = at
    // Back on an older phone turns the page behind an open sheet.
    setSheet(null)
    heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [at])

  // For a laptop on a table or a TV.
  useEffect(() => {
    if (sheet) return
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === "ArrowRight") next()
      if (event.key === "ArrowLeft") back()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const tapTo = (move: () => void) => (event: React.MouseEvent) => {
    event.preventDefault()
    move()
  }
  const dark = step.kind === "pray"
  const quiet = dark ? "text-on-ink" : "text-muted-foreground"

  return (
    <div className={cn("flex min-h-dvh flex-col", SURFACE[step.kind])}>
      <header className="mx-auto w-full max-w-5xl px-4 lg:px-8">
        <div className="flex h-16 items-center gap-2.5">
          <a
            href={`/study/${lesson.slug}`}
            onClick={tapTo(close)}
            aria-label="Close"
            className="-ml-2.5 mr-auto grid size-11 place-items-center rounded-full"
          >
            <svg viewBox="0 0 16 16" className="size-[18px]" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </a>
          {(step.kind === "question" || step.kind === "live") && (
            <Button variant="outline" size="sm" onClick={() => setSheet("passage")}>
              Passage
            </Button>
          )}
          {step.kind !== "before" && step.kind !== "done" && (
            <Button variant={dark ? "ink" : "outline"} size="sm" onClick={() => setSheet("notes")}>
              Notes
            </Button>
          )}
        </div>
        {at > 0 && at < last && <StepLace step={at} of={last - 1} />}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-5 lg:px-8 lg:pt-10">
        {step.kind === "before" ? (
          <Before heading={heading} lesson={lesson} notes={notes} />
        ) : step.kind === "done" ? (
          <Done heading={heading} lesson={lesson} verse={verse} />
        ) : step.kind === "read" ? (
          <>
            <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
              Read {lesson.passage}
            </h1>
            <p className={cn("mt-1.5 text-[17px]", quiet)}>Out loud. You can take turns.</p>
            <div className="mt-5 max-w-3xl">{scriptureBig}</div>
            <div className="mt-6 border-t-2 border-muted pt-3">{elsewhere}</div>
          </>
        ) : (
          <>
            <h1 ref={heading} tabIndex={-1} className="title-lg outline-none lg:text-[1.75rem]">
              {step.title}
            </h1>
            <p className={cn("mt-3 whitespace-pre-line break-words font-extrabold tracking-[-0.01em]", sizeFor(step.text))}>{step.text}</p>
            {step.hint && <p className={cn("mt-4 text-[17px]", quiet)}>{step.hint}</p>}
          </>
        )}
      </main>

      <nav
        aria-label="Steps"
        className={cn("sticky bottom-0 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5", dark ? "border-ink-line bg-foreground" : "border-foreground", SURFACE[step.kind] ?? "bg-background")}
      >
        <div className="mx-auto grid max-w-5xl grid-cols-[1fr_2fr] gap-3 lg:px-8">
          {at > 0 && (
            <Button asChild size="xl" variant={dark ? "ink" : "outline"} className="min-h-[4.5rem] px-3 [@media(max-height:480px)]:min-h-14">
              <a href={`?at=${at - 1}`} onClick={tapTo(back)}>
                Back
              </a>
            </Button>
          )}
          {at < last && (
            <Button asChild size="xl" className={cn("min-h-[4.5rem] [@media(max-height:480px)]:min-h-14", at === 0 && "col-span-2")}>
              <a href={`?at=${at + 1}`} onClick={tapTo(next)}>
                {at === 0 ? "Let's begin" : at === last - 1 ? "Finish" : "Next"}
              </a>
            </Button>
          )}
          {at === last && (
            <Button asChild size="xl" className="min-h-[4.5rem] [@media(max-height:480px)]:min-h-14">
              <a href={`/study/${lesson.slug}`} onClick={tapTo(close)}>
                Close
              </a>
            </Button>
          )}
        </div>
      </nav>

      <Sheet open={sheet === "passage"} onClose={() => setSheet(null)} title={lesson.passage} size="lg">
        {scripture}
      </Sheet>
      <Sheet open={sheet === "notes"} onClose={() => setSheet(null)} title="Notes for you" size="lg">
        <div className="space-y-6">
          {notes}
          <SomethingSerious />
          <Tips />
        </div>
      </Sheet>
      <StillLoading />
    </div>
  )
}

type Heading = React.RefObject<HTMLHeadingElement | null>

/** What a first-timer needs to hear, and what to know about this lesson. */
function Before({ heading, lesson, notes }: { heading: Heading; lesson: Study; notes: React.ReactNode }) {
  return (
    <div className="max-w-2xl space-y-7">
      <div>
        <p className="text-[15px] font-bold text-accent">
          Leading {lesson.title}, {lesson.passage}
        </p>
        <h1 ref={heading} tabIndex={-1} className="title-xl mt-1 outline-none">
          You can do this.
        </h1>
        <p className="mt-2 text-[17px]">You&apos;ll see one thing at a time. Read it out loud, and let people talk.</p>
      </div>
      <Tips />
      {notes && (
        <section aria-labelledby="notes">
          <h2 id="notes" className="title-lg mb-2">
            About this lesson
          </h2>
          {notes}
        </section>
      )}
      <SomethingSerious />
    </div>
  )
}

function Tips() {
  return (
    <ul className="space-y-3 rounded-2xl bg-secondary px-4 py-4">
      <li>
        <strong className="font-extrabold">Quiet is fine.</strong> People are thinking. Count to ten before you say more.
      </li>
      <li>
        <strong className="font-extrabold">You don&apos;t need every answer.</strong> &quot;Good question, let&apos;s look at the passage again&quot; is a good answer.
      </li>
      <li>
        <strong className="font-extrabold">One person talking a lot?</strong> Say, &quot;Thanks. Who else?&quot; Nobody wants to read? Read it yourself.
      </li>
      <li>
        <strong className="font-extrabold">Short on time?</strong> Skip a question. Three good talks beat six quick ones.
      </li>
    </ul>
  )
}

function Done({ heading, lesson: { slug, title, passage }, verse }: { heading: Heading; lesson: Study; verse: { verse: string; text: string } | null }) {
  async function share() {
    const link = `${window.location.origin}/study/${slug}`
    const about = verse ? `Here's our lesson, "${title}". The verse to learn is ${verse.verse}` : `Here's our lesson, "${title}", ${passage}`
    const result = await shareText(`${about}: ${link}`, title)
    if (result === "copied") toast.success("Copied!", { description: "Paste it in your group chat." })
    if (result === "failed") toast.error("Couldn't share it here", { description: "Open the lesson and copy its link instead." })
  }
  return (
    <div className="max-w-2xl space-y-5">
      <EventPrint seed={slug} width={360} height={84} pivotAt={[0.84, 0.2]} className="h-20 rounded-2xl border-2 border-foreground" />
      <div>
        <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
          Well done!
        </h1>
        <p className="mt-2 text-[17px]">Thank you for leading. {verse && "Before you go, say the memory verse together."}</p>
      </div>
      {verse && (
        <figure>
          <blockquote className="text-2xl font-extrabold leading-snug lg:text-[2.25rem]">{verse.text}</blockquote>
          <figcaption className="mt-2 text-[17px] font-bold text-muted-foreground">{verse.verse}</figcaption>
        </figure>
      )}
      <Button variant="outline" size="lg" onClick={share}>
        Send the lesson to everyone
      </Button>
    </div>
  )
}
