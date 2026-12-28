import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BackLink } from "@/components/public/bible/back-link"
import { Elsewhere } from "@/components/public/bible/elsewhere"
import { InEither } from "@/components/public/bible/in-either"
import { TappablePassage } from "@/components/public/bible/tappable"
import { TextSize } from "@/components/public/bible/text-size"
import { PublicShell } from "@/components/public/shell"
import { PlanDayRead } from "@/components/public/study/plan-day-read"
import { lentHere } from "@/lib/bible/publishers"
import { readPassages } from "@/lib/bible/text"
import { TAGALOG } from "@/lib/bible/versions"
import { linkPreview } from "@/lib/link-preview"
import { briefly, planBySlug } from "@/lib/studies/plans"

interface Props {
  params: Promise<{ slug: string; day: string }>
}

// Nothing in it ever changes, so a day is made the first time someone opens it, and kept.
export const revalidate = false
export const generateStaticParams = () => []

async function find(params: Props["params"]) {
  const { slug, day } = await params
  const plan = planBySlug(slug)
  const reading = plan && /^[1-9]\d?$/.test(day) && plan.days[Number(day) - 1]
  return reading ? { plan, day: Number(day), reading } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params)
  return found ? linkPreview(`Day ${found.day}: ${found.reading.passage}`, `${found.plan.title}. ${found.reading.ask}`) : {}
}

export default async function PlanDayPage({ params }: Props) {
  const found = await find(params)
  if (!found) notFound()
  const { plan, day, reading } = found
  const [passages, tagalog, lent] = await Promise.all([readPassages(reading.passage).then((read) => read!), readPassages(reading.passage, TAGALOG), lentHere()])
  const refs = passages.map(({ ref }) => ref)
  return (
    <PublicShell
      tab="study"
      wide
      back={<BackLink href={`/study/plans/${plan.slug}`}>{plan.title}</BackLink>}
      action={<TextSize />}
      className="mx-auto w-full lg:max-w-2xl"
    >
      <p className="font-bold text-accent">
        Day {day} of {plan.days.length}
      </p>
      <h1 className="title-xl mb-5 mt-1">{reading.passage}</h1>
      <InEither
        english={<TappablePassage book={refs[0].book} parts={passages.flatMap(({ parts }) => parts)} />}
        tagalog={tagalog && <TappablePassage book={refs[0].book} parts={tagalog.flatMap(({ parts }) => parts)} version={TAGALOG} />}
      />
      {reading.note && (
        <section className="mt-8 rounded-2xl border-2 border-edge bg-card px-4 py-4">
          <h2 className="font-extrabold">Good to know</h2>
          <p className="mt-1 text-[1.0625rem] leading-snug">{reading.note}</p>
        </section>
      )}
      <section className="mt-8 rounded-2xl bg-secondary px-4 py-4">
        <h2 className="font-extrabold">Think about it</h2>
        <p className="mt-1 text-[1.1875rem] font-semibold leading-snug">{reading.ask}</p>
      </section>
      <div className="mt-6">
        <PlanDayRead {...briefly(plan)} day={day} />
      </div>
      {plan.hard && (
        <p className="mt-8">
          <span className="font-bold">Is it more than a hard day?</span>{" "}
          <Link href={`/study/plans/${plan.slug}#help`} className="link">
            Here&apos;s where to get help
          </Link>
        </p>
      )}
      <div className="mt-8">
        <InEither follows english={<Elsewhere refs={refs} lent={lent} />} tagalog={tagalog && <Elsewhere refs={refs} lent={lent} inTagalog />} />
      </div>
    </PublicShell>
  )
}
