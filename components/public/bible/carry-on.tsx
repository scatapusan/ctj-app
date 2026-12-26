"use client"

import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { PlanPrint } from "@/components/public/study/plan-print"
import { bookByCode } from "@/lib/bible/books"
import { useKept } from "@/lib/bible/on-this-phone"
import { formatRef, parseRef, refHref } from "@/lib/bible/refs"

const PRINT = { width: 56, height: 56, tile: 13, className: "h-full" }

/** Back to where this phone was reading. Until it has read anything, a good place to start. */
export function CarryOn() {
  const last = parseRef(useKept("ctj-bible") ?? "")
  return (
    <Link
      href={last ? refHref(last) : "/study/plans/start-here"}
      prefetch={false}
      className="flex min-h-[76px] items-center gap-3 rounded-xl border-2 border-foreground bg-secondary p-2 pr-3.5 hover:bg-primary active:bg-primary"
    >
      <span className="size-14 shrink-0 overflow-hidden rounded-md border-2 border-foreground">
        {last ? <EventPrint seed={bookByCode(last.book).slug} {...PRINT} /> : <PlanPrint slug="start-here" {...PRINT} />}
      </span>
      {/* About as long either way, so nothing below it moves once the phone has been asked. */}
      <span className="min-w-0 flex-1">
        <span className="title-md block leading-tight">{last ? `Carry on with ${formatRef(last)}` : "New to the Bible?"}</span>
        <span className="mt-0.5 block text-[15px] text-muted-foreground">{last ? "Where you left off." : "Start with 7 short readings."}</span>
      </span>
      <Chevron />
    </Link>
  )
}
