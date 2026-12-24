import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { cache } from "react"
import { RetreatFlow } from "@/components/public/retreat/retreat-flow"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { readSession } from "@/lib/admin-session"
import { inviteForStory, whenLong } from "@/lib/event-texts"
import { confirmLeader } from "@/lib/leader-check"
import { manilaDay } from "@/lib/manila"
import { getPublicEvent, getPublicEvents, type PublicEvent } from "@/lib/public-events"

type Search = Promise<{ event?: string | string[]; walkin?: string | string[] }>

type Found =
  | { event: PublicEvent; problem: null }
  | { event: null; problem: "none-open" | "not-found" | "not-loaded" }

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

const findRetreat = cache(async (id: string | undefined): Promise<Found> => {
  if (id) {
    const event = await getPublicEvent(id)
    if (event) return { event, problem: null }
    // "Not there" and "couldn't look" come back the same for a single event, so
    // see whether anything can be read at all before calling the link wrong.
    return { event: null, problem: (await getPublicEvents()) ? "not-found" : "not-loaded" }
  }
  const events = await getPublicEvents()
  if (!events) return { event: null, problem: "not-loaded" }
  const next = events.find((event) => event.mode === "retreat" && event.day >= manilaDay())
  return next ? { event: next, problem: null } : { event: null, problem: "none-open" }
})

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const { event } = await findRetreat(one((await searchParams).event))
  if (event?.mode !== "retreat") return { title: "Retreat sign-up" }
  const title = `${event.name} sign-up`
  const description = inviteForStory(event)
  const images = [{ url: `/og?event=${event.id}`, width: 1200, height: 630, alt: event.name }]
  return { title, description, openGraph: { title: event.name, description, images } }
}

async function leaderIsSignedIn(): Promise<boolean> {
  const session = await readSession()
  return session !== null && (await confirmLeader(session)).status !== "ended"
}

export default async function RetreatPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams
  const id = one(params.event)
  const { event, problem } = await findRetreat(id)

  if (problem === "none-open") {
    return (
      <Notice title="No retreat is open right now" action={<HomeLink />}>
        Watch the group chat for the next one. You&apos;ll sign up here once it opens.
      </Notice>
    )
  }
  if (problem === "not-found") {
    return (
      <Notice title="We can't find that retreat" action={<HomeLink />}>
        The link may be old or cut short. Ask a leader for the new one, or scan the QR code again.
      </Notice>
    )
  }
  if (!event) {
    return (
      <Notice
        title="We couldn't load the retreat"
        action={
          <Button size="lg" className="w-full" asChild>
            {/* A plain link, so the browser really asks the server again. */}
            <a href={id ? `/retreat?event=${encodeURIComponent(id)}` : "/retreat"}>Try again</a>
          </Button>
        }
      >
        That&apos;s on us, not your link. Please try again in a bit.
      </Notice>
    )
  }
  if (event.mode !== "retreat") redirect(`/attend?event=${event.id}`)

  const today = manilaDay()
  const leaderWalkIn = one(params.walkin) === "1" && (await leaderIsSignedIn())
  if (event.day < today && !leaderWalkIn) {
    return (
      <Notice title={`${event.name} is over`} action={<HomeLink />}>
        It was on {whenLong(event.day)}. If you were there but you&apos;re not on the list, just tell your leader.
      </Notice>
    )
  }
  // Before the day there is nobody to check in, so a leader gets the ordinary
  // sign-up and is told so, instead of marking people present weeks early.
  const walkIn = !leaderWalkIn ? null : event.day > today ? "early" : "open"
  return <RetreatFlow event={event} today={today} walkIn={walkIn} />
}

const HomeLink = () => (
  <Button variant="outline" size="lg" className="w-full" asChild>
    <Link href="/">See the next event</Link>
  </Button>
)

function Notice({ title, action, children }: { title: string; action: React.ReactNode; children: React.ReactNode }) {
  return (
    <PublicShell>
      <h1 className="title-xl break-words pt-4">{title}</h1>
      <p className="mt-3 text-[17px]">{children}</p>
      <div className="mt-6">{action}</div>
    </PublicShell>
  )
}
