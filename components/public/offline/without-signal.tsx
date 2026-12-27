"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useLeftOnPhone, waitingWords } from "@/components/admin/door/on-this-phone"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { pagesHere, type PagesHere } from "@/components/public/offline/pages-here"
import { useMyBibleToKeep } from "@/components/public/bible/my-bible"
import { useWholeBible } from "@/components/public/offline/whole-bible"
import { HelpRow } from "@/components/public/pray/help-row"
import { PublicShell } from "@/components/public/shell"
import { LessonRow } from "@/components/public/study/lesson-row"
import { PlanPrint } from "@/components/public/study/plan-print"
import { nextDay, usePlanTicks } from "@/components/public/study/plan-ticks"
import type { PublicTab } from "@/components/public/tabs"
import { Button } from "@/components/ui/button"
import { BOOKS } from "@/lib/bible/books"
import { useKept } from "@/lib/bible/on-this-phone"
import { formatRef, parseRef, refHref } from "@/lib/bible/refs"
import { FIRST, inVersion } from "@/lib/bible/versions"
import { heardBack, isBack, onAnswer } from "@/lib/signal"
import type { PlanBrief } from "@/lib/studies/plans"

/** What the page they asked for needs signal for, and what to do about it. */
const WANTED: [address: RegExp, why: string][] = [
  [/^\/(attend|retreat)/, "Checking in needs signal. At church now? Go to a leader at the door. They'll check you in."],
  [/^\/admin\/checkin/, "The door needs signal to open. Until it's back, write down who comes, and tap them in later."],
  [/^\/admin/, "The leaders' pages need signal to open."],
  [/^\/me/, "Your own page needs signal to open."],
  [/^\/pray/, "The prayers need signal to open."],
  [/^\/bible\?/, "Finding a verse needs signal."],
  [/^\/bible\/./, "This chapter isn't on this phone yet."],
  [/^\/study\/plans\/./, "This reading isn't on this phone yet."],
  [/^\/study\/./, "This lesson isn't on this phone yet."],
  [/^\/(\?|$)/, "Checking in needs signal, and so does seeing what's on. At church now? Go to a leader at the door."],
]

const tabFor = (address: string): PublicTab => (/^\/(study|bible|me|pray)\b/.exec(address)?.[1] as PublicTab | undefined) ?? "home"

const never = () => () => {}
/** The page stands in for another one, so its address is the one they asked for. */
const useAddress = () =>
  useSyncExternalStore(
    never,
    () => window.location.pathname + window.location.search,
    () => null,
  )

/** There's signal, but our own server doesn't work. public/sw.js marks the page then. */
const isServerDown = () => "serverDown" in document.documentElement.dataset
const useServerDown = () => useSyncExternalStore(never, isServerDown, () => false)

/** Whether it's worth loading the page they asked for again. */
async function worksAgain(waitMs?: number): Promise<boolean> {
  if (!isServerDown()) return isBack(waitMs)
  const answer = await fetch(window.location.href, { cache: "no-store" }).catch(() => null)
  return answer !== null && answer.status < 500
}

/** In place of a page that isn't on this phone: what that one needs, and what opens without it. */
export function WithoutSignal({ plans }: { plans: PlanBrief[] }) {
  const address = useAddress()
  const down = useServerDown()
  const [here, setHere] = useState<PagesHere | null>(null)
  /** Once it's back, here's what they asked for. More than one of us may notice. */
  const opening = useRef(false)
  const openIt = useCallback(() => {
    if (!opening.current) window.location.reload()
    opening.current = true
  }, [])

  useEffect(() => {
    if (!isServerDown()) heardBack(false)
    pagesHere().then(setHere, () => {})
    const look = async () => document.visibilityState === "visible" && (await worksAgain(9_000)) && openIt()
    const timer = setInterval(look, 10_000)
    window.addEventListener("online", look)
    // Their page came after all, only too late to be shown.
    const stop = isServerDown() ? () => {} : onAnswer(openIt)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", look)
      stop()
    }
  }, [openIt])

  return (
    <PublicShell tab={tabFor(address ?? "/")} wide action={null} className="w-full lg:max-w-2xl">
      <div className="flex items-end justify-between gap-4 pt-2">
        <h1 className="title-xl">{down ? "The app isn't working right now." : "No signal right now."}</h1>
        {!down && <NoBars />}
      </div>
      <p className="mt-3 min-h-[3.25rem] text-[1.0625rem]">
        {down
          ? "It's not your phone. It's on our side, and this page opens again as soon as it works."
          : address !== null && (WANTED.find(([wanted]) => wanted.test(address))?.[1] ?? "This page needs signal to open.")}
      </p>
      <CheckInsHere />
      <TryAgain down={down} onBack={openIt} />
      {/* Calling needs no data. */}
      {address?.startsWith("/pray") && (
        <div className="mt-2">
          <HelpRow />
        </div>
      )}
      {here && <Opens here={here} plans={plans} />}
    </PublicShell>
  )
}

/** Dashed, like everything here that isn't there yet. */
function NoBars() {
  return (
    <svg viewBox="0 0 64 48" className="h-12 w-16 shrink-0" aria-hidden="true">
      {[0, 1, 2, 3].map((n) => (
        <rect key={n} x={2 + n * 16} y={34 - n * 11} width={11} height={12 + n * 11} rx={3} fill="none" stroke="hsl(var(--foreground))" strokeWidth={2.5} strokeDasharray="4 3.5" />
      ))}
    </svg>
  )
}

/** Looks first, so that a no doesn't take this page away and bring it back. */
function TryAgain({ down, onBack }: { down: boolean; onBack: () => void }) {
  const [trying, setTrying] = useState(false)
  const [stillNo, setStillNo] = useState(false)
  async function tryAgain() {
    setTrying(true)
    if (await worksAgain(15_000)) return onBack()
    setTrying(false)
    setStillNo(true)
  }
  return (
    <>
      <Button size="lg" className="mt-4 w-full" busy={trying} busyLabel={down ? "Trying again" : "Looking for signal"} onClick={tryAgain}>
        Try again
      </Button>
      <p role="status" className="mt-2 min-h-6 text-center text-[0.9375rem] font-bold text-muted-foreground">
        {stillNo && !trying && (down ? "Still not working." : "Still no signal.")}
      </p>
    </>
  )
}

/** For a leader whose door closed: nothing they tapped is lost. */
function CheckInsHere() {
  const left = useLeftOnPhone()
  const words = waitingWords(left)
  if (!words) return null
  return (
    <p className="mt-3 rounded-xl border-2 border-dashed border-edge bg-secondary px-4 py-3 font-bold leading-snug">
      {words} safe on this phone. {left.marks + left.undos === 1 ? "It's" : "They're"} sent as soon as you open the leaders&apos; pages with signal.
    </p>
  )
}

const row = "flex min-h-[72px] items-center gap-3 px-3 py-2.5 -outline-offset-4 hover:bg-secondary active:bg-secondary"
const print = { width: 52, height: 52, tile: 12, className: "size-[52px] shrink-0 rounded-lg border-2 border-edge" }

/** What works now, with nothing on it that wouldn't open. */
function Opens({ here, plans }: { here: PagesHere; plans: PlanBrief[] }) {
  // The one they read in, unless there's more here of the first one.
  const mine = useMyBibleToKeep()
  const own = useWholeBible(mine).books ?? 0
  const first = useWholeBible(FIRST).books ?? 0
  const version = own >= first ? mine : FIRST
  const books = Math.max(own, first)
  const whole = books === BOOKS.length
  const last = parseRef(useKept("ctj-bible") ?? "")
  const ticks = usePlanTicks()
  const chapters = whole ? [] : here.chapters.slice(0, 8)
  const started = plans.flatMap((plan) => {
    const page = `/study/plans/${plan.slug}`
    const next = nextDay(plan.days, ticks[plan.slug] ?? [])
    // The next reading if it's here, or else the days, or whichever of them they opened.
    const href = [`${page}/${next}`, page].find((path) => here.plans.includes(path)) ?? here.plans.find((path) => path.startsWith(`${page}/`))
    return href ? [{ ...plan, href, next }] : []
  })
  const rows = books > 0 || here.lessons.length > 0 || started.length > 0

  if (!rows && chapters.length === 0) {
    return (
      <p className="mt-6 rounded-2xl border-2 border-dashed border-border px-5 py-6 text-center text-muted-foreground">
        There&apos;s nothing to read on this phone yet. When you have signal, open the Bible here and tap Keep it. Then it always opens.
      </p>
    )
  }
  return (
    <section aria-labelledby="opens" className="mt-4 space-y-4">
      <h2 id="opens" className="title-lg">
        But you can read
      </h2>
      <ul className="panel divide-y-2 divide-muted overflow-hidden empty:hidden">
        {books > 0 && (
          <li>
            {/* Matthew is the first one that comes. */}
            <Link href={here.books ? "/bible" : inVersion(refHref((whole && last) || parseRef("Matthew 1")!), version)} prefetch={false} className={row}>
              <EventPrint seed="the-word" {...print} />
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] font-extrabold leading-tight">
                  {whole ? "The whole Bible" : `${books} ${books === 1 ? "book" : "books"} of the Bible`}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {!whole ? "The others come when there's signal" : last ? `You were at ${formatRef(last)}` : "Any book, any chapter"}
                </span>
              </span>
              <Chevron />
            </Link>
          </li>
        )}
        {here.lessons.map((lesson) => (
          <li key={lesson.slug}>
            <LessonRow lesson={lesson} href={lesson.href} />
          </li>
        ))}
        {started.map(({ slug, title, days, href, next }) => (
          <li key={slug}>
            <Link href={href} prefetch={false} className={row}>
              <PlanPrint slug={slug} {...print} />
              <span className="min-w-0 flex-1">
                <span className="block text-[1.0625rem] font-extrabold leading-tight">{title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{next ? `Day ${next} is next` : `You've read all ${days} days`}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
      {chapters.length > 0 && (
        <div>
          <h3 className="mb-2 font-extrabold">Chapters you&apos;ve opened</h3>
          <ul className="flex flex-wrap gap-2">
            {chapters.map(({ href, name }) => (
              <li key={href}>
                <Link href={href} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border-2 border-edge bg-card px-4 font-extrabold hover:bg-secondary active:bg-secondary">
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
