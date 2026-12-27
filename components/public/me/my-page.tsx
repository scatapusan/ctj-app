"use client"

import { EventPrint } from "@/components/brand/event-print"
import { Lace } from "@/components/brand/lace"
import { WalkStrip } from "@/components/brand/year-strip"
import { Circle, CircleFailed } from "@/components/public/me/circle"
import { Details } from "@/components/public/me/details"
import type { Profile } from "@/components/public/me/profile"
import { ThisPhone } from "@/components/public/me/this-phone"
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
  profile: { member, events, circle, circleFailed },
  today,
  onReloadCircle,
  onEdit,
  onMet,
  onTalked,
  onChangeLast,
  onChangePin,
  remembered,
  onRemembered,
  onForgotten,
}: {
  profile: Profile
  today: string
  onReloadCircle: () => Promise<void>
  onEdit: (topic: TopicKey) => void
  /** With whom: the id of a Lifeline, or of someone they disciple. */
  onMet: (id: string) => void
  /** With whom: the id of someone they disciple. */
  onTalked: (id: string) => void
  /** The last time that Lifeline met wasn't recorded right. */
  onChangeLast: (id: string) => void
  onChangePin: () => void
  /** Whether this phone knows them. */
  remembered: boolean
  onRemembered: () => void
  onForgotten: () => void
}) {
  const name = `${member.first_name} ${member.last_name}`
  return (
    <Step
      title={
        <span className="flex items-center gap-3.5">
          <PersonAvatar name={name} photoUrl={member.photo_url} seed={member.id} className="size-16 text-[20px]" />
          <span className="min-w-0">
            My page
            <span className="mt-1 block break-words text-[1.0625rem] font-bold leading-tight tracking-normal text-muted-foreground">{name}</span>
          </span>
        </span>
      }
    >
      <div className="gap-10 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          {circle && <Circle circle={circle} today={today} leader={member.is_admin || member.is_youth_ya_core} onMet={onMet} onTalked={onTalked} onChangeLast={onChangeLast} />}
          {circleFailed && <CircleFailed onRetry={onReloadCircle} />}
          <Seminars member={member} />
          <Year events={events} today={today} />
        </div>
        <section className="mt-9 lg:mt-0" aria-labelledby="details">
          <h2 id="details" className="title-lg mb-3 lg:sr-only">
            My details
          </h2>
          <Details member={member} circle={circle} today={today} onEdit={onEdit} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border-2 border-foreground bg-card py-3 pl-4 pr-4">
            <h3 className="title-md">PIN</h3>
            <Button id="open-change-pin" variant="outline" size="sm" onClick={onChangePin}>
              Change PIN
            </Button>
          </div>
          <ThisPhone memberId={member.id} remembered={remembered} onRemembered={onRemembered} onForgotten={onForgotten} />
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
      {open && <p className="mt-4 text-[0.9375rem] text-muted-foreground">Finished one that isn&apos;t here? Tell your leader.</p>}
    </section>
  )
}

function Year({ events, today }: { events: Profile["events"]; today: string }) {
  if (events.length === 0) {
    return (
      <Empty title="Your year starts here">
        The events you come to will show up here. See you at the next one!
      </Empty>
    )
  }
  const months = lastTwelveMonths(today)
  const thisYear = months[0].slice(0, 4) === today.slice(0, 4)
  const recent = events.filter((event) => event.day.slice(0, 7) >= months[0])
  return (
    <section className="panel px-4 pb-3 pt-3.5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="title-md">{thisYear ? `Your ${today.slice(0, 4)}` : "Your last twelve months"}</h2>
        {recent.length > 0 && (
          <p className="shrink-0 text-[0.9375rem] font-bold tabular-nums">
            {recent.length} {recent.length === 1 ? "event" : "events"}
          </p>
        )}
      </div>
      <WalkStrip points={recent.map(({ id, name, day }) => ({ eventId: id, name, day }))} today={today} />
      <Disclosure title="Everything you've been to" className="mt-4 border-t-2 border-foreground pt-1.5">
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
