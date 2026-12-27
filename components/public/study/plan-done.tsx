"use client"

import { PlanCard } from "@/components/public/study/plan-cards"
import { nextDay, usePlanTicks } from "@/components/public/study/plan-ticks"
import type { PlanBrief } from "@/lib/studies/plans"

/** Every day read. "Well done" is for the moment it happens; after that it only says so, and what there is to read next. */
export function PlanDone({ plan, others, now }: { plan: PlanBrief; others: PlanBrief[]; now?: boolean }) {
  const ticks = usePlanTicks()
  const another = others.find((one) => nextDay(one.days, ticks[one.slug] ?? []) !== null)
  return (
    <section className="space-y-5">
      <div role="status">
        {now && <h2 className="title-xl mb-2">Well done!</h2>}
        <p className={now ? "text-[1.0625rem]" : "title-lg"}>You&apos;ve read all {plan.days} days.</p>
        {now && <p className="mt-1 text-[1.0625rem]">What stayed with you? Tell a friend, or your Lifeline.</p>}
      </div>
      {another && (
        <div>
          <h3 className="title-md mb-2">Something to read next</h3>
          <PlanCard plan={another} next={ticks[another.slug]?.length ? nextDay(another.days, ticks[another.slug]) : null} />
        </div>
      )}
    </section>
  )
}
