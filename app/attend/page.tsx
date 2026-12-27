import type { Metadata } from "next"
import { Suspense } from "react"
import { Attend, eventById, one, type Asked } from "./attend"
import { Looking } from "./looking"
import { whereAndWhen } from "@/components/public/event-hero"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { whenShort } from "@/lib/event-texts"

interface Props {
  searchParams: Promise<Asked>
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const id = one((await searchParams).event)
  const event = id ? await eventById(id) : null
  if (!event) return { title: "Check in", description: "Here already? Check in with your email or cellphone number." }
  const description = [whenShort(event.day), whereAndWhen(event)].filter(Boolean).join(", ")
  return {
    title: event.name,
    description,
    openGraph: {
      type: "website",
      siteName: "CTJCC Marikina",
      locale: "en_PH",
      title: event.name,
      description,
      images: [{ url: `/og?event=${event.id}`, width: 1200, height: 630, alt: `${event.name}, ${description}` }],
    },
  }
}

/**
 * Each address has a Suspense of its own, and so it can't be loading.tsx. That
 * one would stay the same from one of these pages to the next, and then every
 * third tap on "Not this one?" did nothing: React had the answer, and never drew
 * it (Next 15.5 with its own React 19.2).
 */
export default async function AttendPage({ searchParams }: Props) {
  const params = await searchParams
  return (
    // The second tap on "Not this one?" is on the first event of the list by then.
    <SteadyTaps>
      <Suspense key={JSON.stringify(params)} fallback={<Looking />}>
        <Attend params={params} />
      </Suspense>
    </SteadyTaps>
  )
}
