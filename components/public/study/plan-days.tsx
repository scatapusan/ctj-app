"use client"

import Link from "next/link"
import { useId } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { Chevron } from "@/components/public/check-in/event-row"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { PlanDone } from "@/components/public/study/plan-done"
import { nextDay, startAgain, tick, usePlanTicks } from "@/components/public/study/plan-ticks"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import type { PlanBrief } from "@/lib/studies/plans"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** The days of a plan, what's next, and which ones this phone has read. */
export function PlanDays({ plan, passages, others }: { plan: PlanBrief; passages: string[]; others: PlanBrief[] }) {
  const ticked = usePlanTicks()[plan.slug] ?? []
  const next = nextDay(plan.days, ticked)
  /** How far the lace goes. A day that was skipped stays open on the way. */
  const reach = Math.max(0, ...ticked)
  const id = useId()
  const { confirm, confirmDialog } = useConfirm()
  const page = `/study/plans/${plan.slug}`

  function tap(day: number, read: boolean) {
    tick(plan.slug, day, read)
    if (read && nextDay(plan.days, [...ticked, day]) === null) toast.success(`Well done! You've read all ${plan.days} days.`)
  }

  async function again() {
    const yes = await confirm({
      title: `Start "${plan.title}" again?`,
      body: "This takes away your ticks for this plan. The other plans stay as they are.",
      confirmLabel: "Start again",
      tone: "default",
    })
    if (yes) startAgain(plan.slug)
  }

  return (
    <div className="space-y-8">
      {next && <KeepForLater path={`${page}/${next}`} />}
      {next ? (
        <Button size="xl" className="w-full flex-col gap-0.5 py-3" asChild>
          <Link href={`${page}/${next}`} prefetch={false}>
            <span className="flex items-center gap-2">
              {/* A new one for a new day, also on a page that Chrome has translated. */}
              <OnTheWay key={next}>Read day {next}</OnTheWay>
            </span>
            <span className="whitespace-normal text-base font-bold tracking-normal">{passages[next - 1]}</span>
          </Link>
        </Button>
      ) : (
        <PlanDone plan={plan} others={others} />
      )}

      <section aria-labelledby={id}>
        <h2 id={id} className="title-lg">
          The days
        </h2>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          Only this phone keeps your ticks, so nobody else sees them. An iPhone may forget them after a week away. If it does, tick them again.
        </p>
        <ol className="relative z-0 mt-3">
          {passages.map((passage, i) => (
            <li key={i} className="relative flex items-center">
              {i + 1 <= reach && <Cord day={i + 1} last={i + 1 === reach} />}
              <label className={cn("relative z-10 -ml-3 grid size-16 shrink-0 cursor-pointer place-items-center", side(i + 1) > 0 ? "pl-3" : "pr-3")}>
                <Checkbox
                  aria-label={`I've read day ${i + 1}`}
                  checked={ticked.includes(i + 1)}
                  onCheckedChange={(checked) => tap(i + 1, checked === true)}
                  className="size-8 rounded-full data-[state=unchecked]:border-dashed"
                />
              </label>
              <Link
                href={`${page}/${i + 1}`}
                prefetch={false}
                className={cn("flex min-h-16 min-w-0 flex-1 items-center gap-3 pl-1", i > 0 && "border-t-2 border-dashed border-border")}
              >
                <span className="min-w-0 flex-1 py-2">
                  <span className="block text-sm font-bold text-muted-foreground">Day {i + 1}</span>
                  <span className="block font-extrabold leading-tight">{passage}</span>
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ol>
        {ticked.length > 0 && (
          <Button variant="outline" className="mt-5" onClick={again}>
            Start again
          </Button>
        )}
      </section>
      {confirmDialog}
    </div>
  )
}

/** The eyelets of a shoe are in two rows, so the days go left and right in turn. */
const side = (day: number) => (day % 2 ? -1 : 1)

/** The lace, from the day before to this one, and its loose end after the last day they read. */
function Cord({ day, last }: { day: number; last: boolean }) {
  const [from, to] = [32 - side(day) * 6, 32 + side(day) * 6]
  const cord = day > 1 && `M${from} 0C${from} 34 ${to} 30 ${to} 64`
  const end = last && `M${to} 64c0 18 ${side(day) * -4} 14 ${side(day) * -5} 26`
  return (
    <svg viewBox="0 0 64 100" className="pointer-events-none absolute -left-3 -top-8 h-[6.25rem] w-16" aria-hidden="true">
      {[cord, end].map(
        (path, i) =>
          path && (
            <g key={i} fill="none">
              <path d={path} stroke="hsl(var(--foreground))" strokeWidth="10" className="ya:hidden" />
              <path d={path} stroke="hsl(var(--cord))" strokeWidth="6" className="ya:[stroke-width:4]" />
            </g>
          ),
      )}
      {last && <path d={`M${to - side(day) * 5} 88v6`} stroke="hsl(var(--foreground))" strokeWidth="9" className="ya:[stroke-width:5]" strokeLinecap="round" />}
      {last && <path d={`M${to - side(day) * 5} 89v4`} stroke="hsl(var(--leather))" strokeWidth="4.5" className="ya:hidden" strokeLinecap="round" />}
    </svg>
  )
}
