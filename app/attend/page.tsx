import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { cache } from "react"
import { CheckIn } from "@/components/public/check-in/check-in"
import { EventRow } from "@/components/public/check-in/event-row"
import { ForgetHere } from "@/components/public/check-in/forget"
import { FreshDay } from "@/components/public/check-in/fresh-day"
import { NoCheckIn, type NoCheckInReason } from "@/components/public/check-in/no-check-in"
import { PickEvent } from "@/components/public/check-in/pick-event"
import { EventHero, whereAndWhen } from "@/components/public/event-hero"
import { Going } from "@/components/public/going"
import { ShareAndSave } from "@/components/public/share-and-save"
import { PublicShell } from "@/components/public/shell"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { readSession } from "@/lib/admin-session"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import { passFor, toKnownPeople } from "@/lib/check-in"
import { whenShort } from "@/lib/event-texts"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { lastNights, nextChange, onNow } from "@/lib/on-now"
import { rememberedIds } from "@/lib/people-cookie"
import { getPublicEvent, getPublicEvents, howManyGoing, type PublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"

interface Props {
  searchParams: Promise<Partial<Record<"event" | "new" | "going" | "here" | "pick" | "pass", string | string[]>>>
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

const listEvents = cache(() => getPublicEvents())

/** The event a link names. It's usually in the list we load anyway. */
const eventById = cache(
  async (id: string) => (await listEvents())?.find((event) => event.id === id) ?? (await getPublicEvent(id)),
)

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

/** Who this phone remembers, and the passes of those already in. Nobody, if we can't tell. */
const whoWeKnow = cache(async (event: PublicEvent): Promise<{ remembered: KnownPerson[]; passes: PassInfo[] }> => {
  const nobody = { remembered: [], passes: [] }
  const ids = await rememberedIds()
  if (ids.length === 0) return nobody
  try {
    const supabase = createRouteHandlerClient()
    const { data, error } = await supabase.from("members").select("id, first_name, last_name, birthdate").in("id", ids)
    if (error) throw new Error(error.message)
    const members = ids.map((id) => data.find((member) => member.id === id)).filter((member) => member !== undefined)
    const remembered = await toKnownPeople(supabase, members, event)
    const passes = await Promise.all(
      remembered.flatMap((person, i) =>
        person.attendedAt ? passFor(supabase, members[i], event, { at: person.attendedAt, already: true }) : [],
      ),
    )
    return { remembered, passes }
  } catch (error) {
    console.error("remembered people failed:", error)
    return nobody
  }
})

async function areAllIn(event: PublicEvent): Promise<boolean> {
  const { remembered, passes } = await whoWeKnow(event)
  return remembered.length > 0 && remembered.length === passes.length
}

/** Who invited someone can only be saved once its column exists. */
async function canSaveInviter(): Promise<boolean> {
  const { error } = await createRouteHandlerClient().from("members").select("invited_by").limit(1)
  return !isMissing(error)
}

export default async function AttendPage({ searchParams }: Props) {
  const params = await searchParams
  const id = one(params.event)
  const isNew = one(params.new) === "1"
  /** The codes at the door have this in them, and so does "I'm here already". */
  const here = one(params.here) === "1"
  const isComing = one(params.going) === "1"
  const now = new Date()
  const today = manilaDay(now)

  const events = await listEvents()
  const on = onNow(events ?? [], now)
  const open = on.length > 0 ? on : lastNights(events ?? [], now)
  const next = events?.find((event) => event.window === "upcoming") ?? null
  /** All they could be at, also this evening's in the morning. */
  const around = (events ?? []).filter((event) => event.day === today || open.includes(event))

  const picking = !id && (open.length > 1 || (one(params.pick) === "1" && around.length > 1))
  const chosen = id ? await eventById(id) : picking ? null : (open[0] ?? null)
  if (chosen?.mode === "retreat") redirect(`/retreat?event=${chosen.id}`)

  // Earlier that day most of them are still at home. Whoever isn't says so, or is on the list already: all of them that this phone knows.
  const early = Boolean(chosen?.doorsOpen) && !isNew && !here && (isComing || !(await areAllIn(chosen!)))
  if (chosen?.window === "open" && !early) {
    const [{ remembered, passes }, session, askInviter] = await Promise.all([
      whoWeKnow(chosen),
      readSession(),
      canSaveInviter(),
    ])
    return (
      <CheckIn
        key={chosen.id}
        event={chosen}
        today={today}
        remembered={remembered}
        passes={passes}
        next={next}
        leaderPhone={session !== null}
        isNew={isNew}
        show={one(params.pass)}
        askInviter={askInviter}
        others={around.some((event) => event.id !== chosen.id)}
        // The code on the wall leads to whatever is on, so a tab that stays open has to move on. A link is about its own event.
        now={now.getTime()}
        until={id ? null : nextChange(events ?? [], now)}
      />
    )
  }

  if (picking) {
    return (
      <Page today={today} now={now} until={nextChange(events!, now)}>
        <PickEvent events={one(params.pick) === "1" ? around : open} today={today} isNew={isNew} here={here} />
      </Page>
    )
  }

  const current = open.find((event) => event.id !== chosen?.id) ?? null
  if (chosen && (chosen.window === "upcoming" || early)) {
    const [{ remembered, passes }, session, howMany] = await Promise.all([whoWeKnow(chosen), readSession(), howManyGoing(chosen.id)])
    return (
      <Page today={today} now={now} until={chosen.doorsOpen}>
        <SteadyTaps>
          <div className="space-y-5">
            <Going
              key={chosen.id}
              event={chosen}
              today={today}
              poster={<EventHero event={chosen} today={today} heading="h2" />}
              howMany={howMany}
              remembered={remembered.filter((person) => person.state !== "attended")}
              passes={passes}
              leaderPhone={session !== null}
              ask={isComing}
            />
            <ShareAndSave event={chosen} />
            {current && (
              <section className="space-y-3">
                <h2 className="title-lg">Happening today</h2>
                <EventRow event={current} today={today} />
              </section>
            )}
          </div>
        </SteadyTaps>
      </Page>
    )
  }

  let reason: NoCheckInReason
  if (chosen) reason = { why: "over", event: chosen }
  // Not found and couldn't look aren't the same: only one of them is an old link.
  else if (events === null || chosen === undefined) reason = { why: "not-loaded" }
  else reason = { why: id ? "unknown" : "nothing-today" }

  return (
    <Page today={today} now={now}>
      <NoCheckIn reason={reason} today={today} current={current} next={next} />
      <div className="mt-6">
        <ForgetHere ids={await rememberedIds()} />
      </div>
    </Page>
  )
}

/**
 * Every page here except the check-in form. A tab left open since last night
 * would still say "See you tomorrow!" at the door, so these ask for the new day
 * by themselves, unless somebody is typing.
 */
function Page({ today, now, until, children }: { today: string; now: Date; until?: number | null; children: React.ReactNode }) {
  return (
    <PublicShell action={null}>
      <FreshDay day={today} now={now.getTime()} until={until} />
      {children}
    </PublicShell>
  )
}
