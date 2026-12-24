"use client"

import { EventPrint } from "@/components/brand/event-print"
import { Lace } from "@/components/brand/lace"
import { WalkStrip } from "@/components/brand/year-strip"
import { Details } from "@/components/public/me/details"
import type { Profile } from "@/components/public/me/profile"
import { seminarSteps, type TopicKey } from "@/components/public/me/topics"
import { Step } from "@/components/public/step"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { shortDay } from "@/lib/manila"
import { lastTwelveMonths } from "@/lib/months"
import type { Member } from "@/lib/types"

/** What a person sees behind their own PIN. */
export function MyPage({
  profile: { member, events },
  today,
  onEdit,
  onChangePin,
}: {
  profile: Profile
  today: string
  onEdit: (topic: TopicKey) => void
  onChangePin: () => void
}) {
  const name = `${member.first_name} ${member.last_name}`
  return (
    <Step
      title={
        <span className="flex items-center gap-3.5">
          <PersonAvatar name={name} photoUrl={member.photo_url} seed={member.id} className="size-16 text-xl" />
          <span className="min-w-0">
            Ang lakad ko
            <span className="mt-1 block break-words text-[17px] font-bold leading-tight tracking-normal text-muted-foreground">{name}</span>
          </span>
        </span>
      }
    >
      <div className="gap-10 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <Seminars member={member} />
          <Year events={events} today={today} />
        </div>
        <section className="mt-9 lg:mt-0" aria-labelledby="details">
          <h2 id="details" className="title-lg mb-3 lg:sr-only">
            Details ko
          </h2>
          <Details member={member} today={today} onEdit={onEdit} />
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border-2 border-foreground bg-card py-3 pl-4 pr-4">
            <h3 className="title-md">PIN</h3>
            <Button id="open-change-pin" variant="outline" size="sm" onClick={onChangePin}>
              Palitan ang PIN
            </Button>
          </div>
        </section>
      </div>
    </Step>
  )
}

function Seminars({ member }: { member: Member }) {
  const steps = seminarSteps(member)
  const open = !member.baptized_in_water || steps.some((step) => !step.done)
  return (
    <section className="panel overflow-hidden px-4 pb-4 pt-3.5">
      <h2 className="title-md">Seminars</h2>
      <Lace steps={steps} animate className="-mx-4 mt-1" />
      {member.baptized_in_water && (
        <p className="mt-4 flex items-center gap-2.5 font-bold">
          <svg viewBox="0 0 20 20" className="size-5 shrink-0" aria-hidden="true">
            <circle cx="10" cy="10" r="8.5" className="fill-primary stroke-foreground" strokeWidth="2.5" />
            <circle cx="10" cy="10" r="3" className="fill-foreground" />
          </svg>
          Baptized in water
        </p>
      )}
      {open && <p className="mt-4 text-[15px] text-muted-foreground">May natapos ka na wala dito? Sabihin mo sa leader mo.</p>}
    </section>
  )
}

function Year({ events, today }: { events: Profile["events"]; today: string }) {
  if (events.length === 0) {
    return (
      <Empty title="Dito magsisimula ang lakad mo">
        Bawat event na mapupuntahan mo, may sariling print dito. Kita-kits sa susunod!
      </Empty>
    )
  }
  const months = lastTwelveMonths(today)
  const thisYear = months[0].slice(0, 4) === today.slice(0, 4)
  const recent = events.filter((event) => event.day.slice(0, 7) >= months[0])
  return (
    <section className="panel px-4 pb-3 pt-3.5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="title-md">{thisYear ? `${today.slice(0, 4)} mo` : "Nitong nakaraang taon"}</h2>
        {recent.length > 0 && (
          <p className="shrink-0 text-[15px] font-bold tabular-nums">
            {recent.length} {recent.length === 1 ? "event" : "events"}
          </p>
        )}
      </div>
      <WalkStrip points={recent.map(({ id, name, day }) => ({ eventId: id, name, day }))} today={today} />
      <Disclosure title="Lahat ng napuntahan mo" className="mt-4 border-t-2 border-foreground pt-1.5">
        <ul className="space-y-3 pb-2">
          {[...events].reverse().map((event) => (
            <li key={event.id} className="flex items-center gap-3">
              <span className="size-11 shrink-0 overflow-hidden rounded-lg border-2 border-foreground">
                <EventPrint seed={event.id} width={44} height={44} tile={11} className="h-full" />
              </span>
              <span className="min-w-0">
                <span className="block break-words font-bold leading-snug">{event.name}</span>
                <span className="block text-sm tabular-nums text-muted-foreground">{shortDay(event.day, today)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Disclosure>
    </section>
  )
}
