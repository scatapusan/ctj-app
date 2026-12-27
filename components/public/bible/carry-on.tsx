"use client"

import Link from "next/link"
import { ArrowOnTheWay } from "@/components/public/bible/on-the-way"
import { EventPrint } from "@/components/brand/event-print"
import { useMyBible } from "@/components/public/bible/my-bible"
import { PlanPrint } from "@/components/public/study/plan-print"
import { nextDay, usePlanTicks } from "@/components/public/study/plan-ticks"
import { bookByCode } from "@/lib/bible/books"
import { useKept } from "@/lib/bible/on-this-phone"
import { formatRef, parseRef, refHref } from "@/lib/bible/refs"
import { inVersion } from "@/lib/bible/versions"
import type { PlanBrief } from "@/lib/studies/plans"

const PRINT = { width: 56, height: 56, tile: 13, className: "h-full" }
/** Where to begin, and what's good after that. */
const [FIRST, THEN] = ["start-here", "mark"]

interface Way {
  href: string
  print: React.ReactNode
  title: string
  about: string
}

/** Back to where this phone was reading: a chapter, or the next day of a plan. Until it has read anything, a good place to start. */
function useWay(plans: Pick<PlanBrief, "slug" | "title" | "days">[]): Way {
  const last = parseRef(useKept("ctj-bible") ?? "")
  const mine = useMyBible()
  const ticks = usePlanTicks()
  if (last) return { href: inVersion(refHref(last), mine), print: <EventPrint seed={bookByCode(last.book).slug} {...PRINT} />, title: `Carry on with ${formatRef(last)}`, about: "Where you left off." }

  const print = (slug: string) => <PlanPrint slug={slug} {...PRINT} />
  for (const { slug, title, days } of plans) {
    const read = ticks[slug] ?? []
    const next = nextDay(days, read)
    if (read.length > 0 && next) return { href: `/study/plans/${slug}/${next}`, print: print(slug), title: `Carry on with ${title}`, about: `Day ${next} is next.` }
  }
  const then = ticks[FIRST]?.length && plans.find(({ slug }) => slug === THEN)
  if (then) return { href: `/study/plans/${THEN}`, print: print(THEN), title: `Next: ${then.title}`, about: "A little every day." }
  return { href: `/study/plans/${FIRST}`, print: print(FIRST), title: "New to the Bible?", about: "Start with 7 short readings." }
}

export function CarryOn({ plans }: { plans: Pick<PlanBrief, "slug" | "title" | "days">[] }) {
  const { href, print, title, about } = useWay(plans)
  return (
    <Link
      href={href}
      prefetch={false}
      className="group flex min-h-[76px] items-center gap-3 rounded-xl border-2 border-edge bg-secondary p-2 pr-3.5 hover:bg-primary hover:text-primary-foreground active:bg-primary active:text-primary-foreground"
    >
      <span className="size-14 shrink-0 overflow-hidden rounded-md border-2 border-edge">{print}</span>
      {/* About as long every time, so nothing below it moves once the phone has been asked. */}
      <span className="min-w-0 flex-1">
        <span className="title-md block leading-tight">{title}</span>
        <span className="mt-0.5 block text-[0.9375rem] text-muted-foreground group-hover:text-primary-foreground group-active:text-primary-foreground">{about}</span>
      </span>
      <ArrowOnTheWay />
    </Link>
  )
}
