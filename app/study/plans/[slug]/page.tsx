import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BackLink } from "@/components/public/bible/back-link"
import { GetHelp } from "@/components/public/pray/get-help"
import { PublicShell } from "@/components/public/shell"
import { PlanDays } from "@/components/public/study/plan-days"
import { PlanPrint } from "@/components/public/study/plan-print"
import { linkPreview } from "@/lib/link-preview"
import { briefly, PLANS, planBySlug } from "@/lib/studies/plans"

interface Props {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false
export const generateStaticParams = () => PLANS.map(({ slug }) => ({ slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const plan = planBySlug((await params).slug)
  return plan ? linkPreview(plan.title, plan.about) : {}
}

export default async function PlanPage({ params }: Props) {
  const plan = planBySlug((await params).slug)
  if (!plan) notFound()
  return (
    <PublicShell tab="study" wide back={<BackLink href="/study">Study</BackLink>} className="mx-auto w-full lg:max-w-2xl">
      <article className="panel mb-6 overflow-hidden">
        <PlanPrint slug={plan.slug} width={360} height={140} className="h-32 border-b-2 border-foreground" />
        <div className="px-4 pb-5 pt-4">
          <h1 className="title-xl">{plan.title}</h1>
          <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">{plan.about}</p>
          {plan.more && <p className="mt-2">{plan.more}</p>}
        </div>
      </article>
      <PlanDays {...briefly(plan)} passages={plan.days.map((day) => day.passage)} />
      {plan.hard && (
        <section id="help" className="mt-12">
          <h2 className="title-lg mb-3">Is it more than a hard day?</h2>
          <GetHelp />
        </section>
      )}
    </PublicShell>
  )
}
