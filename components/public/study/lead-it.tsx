"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { EventPrint } from "@/components/brand/event-print"
import { asBigAsFits } from "@/components/public/as-big-as-fits"
import { SomethingSerious } from "@/components/public/study/something-serious"
import { StepLace } from "@/components/public/study/step-lace"
import { StillLoading } from "@/components/public/still-loading"
import { useOneAtATime } from "@/components/public/use-one-at-a-time"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { Study } from "@/lib/api-types"
import { theirWeMet } from "@/lib/left-the-console"
import { ourAddress } from "@/lib/our-address"
import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"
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

/**
 * For whoever is holding the phone, perhaps for the first time: one thing at a
 * time, big enough to read out, and the screen stays on.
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
  const steps = stepsOf(lesson)
  const last = steps.length - 1
  const [sheet, setSheet] = useState<"passage" | "notes" | null>(null)
  const { at, heading, next, back, close } = useOneAtATime({
    name: "at",
    first: 0,
    last,
    paused: sheet !== null,
    // Back on an older phone turns the page behind an open sheet.
    onMove: () => setSheet(null),
    onLeave: () => router.replace(`/study/${lesson.slug}`),
  })
  const step = steps[at]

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
            <p className={cn("mt-1.5 text-[1.0625rem]", quiet)}>Out loud. You can take turns.</p>
            <div className="mt-5 max-w-3xl">{scriptureBig}</div>
            <div className="mt-6 border-t-2 border-muted pt-3">{elsewhere}</div>
          </>
        ) : (
          <>
            <h1 ref={heading} tabIndex={-1} className="title-lg outline-none lg:text-[1.75rem]">
              {step.title}
            </h1>
            <p className={cn("mt-3 whitespace-pre-line break-words font-extrabold tracking-[-0.01em]", asBigAsFits(step.text))}>{step.text}</p>
            {step.hint && <p className={cn("mt-4 text-[1.0625rem]", quiet)}>{step.hint}</p>}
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
        <p className="text-[0.9375rem] font-bold text-accent">
          Leading {lesson.title}, {lesson.passage}
        </p>
        <h1 ref={heading} tabIndex={-1} className="title-xl mt-1 outline-none">
          You can do this.
        </h1>
        <p className="mt-2 text-[1.0625rem]">You&apos;ll see one thing at a time. Read it out loud, and let people talk.</p>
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
    const link = `${ourAddress()}/study/${slug}`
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
        <p className="mt-2 text-[1.0625rem]">Thank you for leading. {verse && "Before you go, say the memory verse together."}</p>
      </div>
      {verse && (
        <figure>
          <blockquote className="text-2xl font-extrabold leading-snug lg:text-[2.25rem]">{verse.text}</blockquote>
          <figcaption className="mt-2 text-[1.0625rem] font-bold text-muted-foreground">{verse.verse}</figcaption>
        </figure>
      )}
      <ThenWeMet />
      <Button variant="outline" size="lg" onClick={share}>
        Send the lesson to everyone
      </Button>
    </div>
  )
}

const never = () => () => {}

/** While they still remember it: the page that has it for them. */
function ThenWeMet() {
  const page = useSyncExternalStore(never, theirWeMet, () => null)
  const link = (href: string, name: string) => (
    <Link href={href} prefetch={false} className="link">
      {name}
    </Link>
  )
  return (
    <p className="text-[1.0625rem]">
      {page?.includes("/lifelines/") ? (
        <>Now go back to {link(page, "the Lifeline")}</>
      ) : (
        <>Is this your Lifeline, or someone you disciple? Open {page ? link(page, "Disciples") : link("/me", "My page")}</>
      )}{" "}
      and tap <strong className="whitespace-nowrap font-extrabold">We met</strong>.
    </p>
  )
}
