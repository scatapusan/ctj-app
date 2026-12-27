"use client"

import Link from "next/link"
import { PlanPrint } from "@/components/public/study/plan-print"
import { nextDay, usePlanTicks } from "@/components/public/study/plan-ticks"
import { Tag } from "@/components/ui/tag"
import type { PlanBrief } from "@/lib/studies/plans"

/**
 * On a phone they go off the edge, so it's plain there are more. A plan they're
 * in the middle of comes first. Without scroll snapping, which would hold on to
 * the card that was first before that.
 */
export function PlanCards({ plans }: { plans: PlanBrief[] }) {
  const ticks = usePlanTicks()
  const next = (plan: PlanBrief) => (ticks[plan.slug]?.length ? nextDay(plan.days, ticks[plan.slug]) : null)
  return (
    <ul className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0">
      {[...plans]
        .sort((a, b) => Number(next(b) !== null) - Number(next(a) !== null))
        .map((plan) => (
          <li key={plan.slug} className="w-[min(14.5rem,80vw)] shrink-0 lg:w-auto">
            <PlanCard plan={plan} next={next(plan)} />
          </li>
        ))}
    </ul>
  )
}

export function PlanCard({ plan, next }: { plan: PlanBrief; /** The day they're at, once they've begun. */ next?: number | null }) {
  return (
    <Link
      href={`/study/plans/${plan.slug}`}
      prefetch={false}
      className="flex h-full flex-col overflow-hidden rounded-2xl border-2 border-foreground bg-card hover:bg-secondary active:bg-secondary"
    >
      <PlanPrint slug={plan.slug} width={232} height={84} tile={18} pivot={0.9} className="h-[84px] shrink-0 border-b-2 border-foreground" />
      <span className="flex flex-1 flex-col px-3.5 pb-3.5 pt-3">
        <span className="title-md leading-tight">{plan.title}</span>
        <span className="mb-3 mt-1 text-[0.9375rem] leading-snug text-muted-foreground">{plan.about}</span>
        <span className="mt-auto">{next ? <Tag tone="new">Day {next} is next</Tag> : <Tag>{plan.days} days</Tag>}</span>
      </span>
    </Link>
  )
}
