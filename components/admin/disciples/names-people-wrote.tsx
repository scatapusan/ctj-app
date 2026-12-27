"use client"

import Link from "next/link"
import { useConsole } from "@/components/admin/console"
import { walkingWith, type Change } from "@/components/admin/disciples/changes"
import { NameRows, REMOVED, Undo, useAnswer, WhichOne, Wrote } from "@/components/admin/disciples/name-rows"
import { byDiscipler, keyOf, sortOut, useSeen, type Seen } from "@/components/admin/disciples/sort-names"
import type { useLifelines } from "@/components/admin/disciples/use-lifelines"
import type { useLinks } from "@/components/admin/disciples/use-links"
import { theNames } from "@/components/admin/disciples/words"
import { WrittenLifelineCard } from "@/components/admin/disciples/written-lifeline-card"
import { pairOf, type WrittenName } from "@/components/admin/disciples/written-names"
import { personHref } from "@/components/admin/people/person-href"
import { callName, Chevron, PersonLine } from "@/components/admin/person-line"
import { BackLink } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import type { DisciplesResponse } from "@/lib/api-types"
import { cn } from "@/lib/utils"

type Links = ReturnType<typeof useLinks>
type ChangeLifeline = ReturnType<typeof useLifelines>

const namesIn = (count: number) => (count === 1 ? "1 name" : `${count} names`)

/** On Everyone, for as long as there's something to connect. After the first week it's gone by itself. */
export function NamesPanel({ data }: { data: DisciplesResponse }) {
  const { memberId } = useConsole()
  const { sure, unsure, lifelines, unknown } = sortOut(data, memberId)
  const left = sure.length + unsure.length + lifelines.length
  if (left + unknown.length === 0) return null
  return (
    <Link href="?view=names" className={cn("panel flex items-center gap-3 px-4 py-3.5 hover:bg-secondary", left > 0 && "bg-secondary")}>
      <span className="min-w-0 flex-1">
        <span className="title-md block">Names people wrote</span>
        <span className="block text-[0.9375rem] leading-snug">
          {left > 0 ? `${left} to connect: who disciples them, and who leads their Lifeline.` : `${namesIn(unknown.length)} we couldn't tell. You may know who they are.`}
        </span>
      </span>
      <Chevron />
    </Link>
  )
}

/** Everything people typed about disciplers, disciples and Lifelines, to connect to real people, a tap each. */
export function NamesPeopleWrote({
  data,
  links,
  changeLifeline,
  change,
}: {
  data: DisciplesResponse
  links: Links
  changeLifeline: ChangeLifeline
  change: (apply: Change) => void
}) {
  const { memberId } = useConsole()
  const { sure, unsure, lifelines, unknown } = sortOut(data, memberId)
  const groups = byDiscipler(useSeen(sure, keyOf))
  const questions = useSeen(unsure, keyOf)
  const theirLifelines = useSeen(lifelines, (group) => group.leader.memberId)
  const riddles = useSeen(unknown, keyOf)
  const left = sure.length + unsure.length + lifelines.length
  const seen = groups.length + questions.length + theirLifelines.length
  return (
    <div className="max-w-3xl">
      <BackLink href="?view=everyone" label="Everyone" />
      <h1 className="title-xl">Names people wrote</h1>
      <p role="status" className="mb-6 mt-2 text-[1.0625rem] text-muted-foreground">
        {left > 0 ? `${namesIn(left)} to connect. Say yes to what you know is right.` : seen > 0 && "All done."}
      </p>
      <div className="space-y-8">
        {theirLifelines.length > 0 && (
          <section aria-labelledby="names-lifelines">
            <h2 id="names-lifelines" className="title-lg mb-3">
              Lifelines
            </h2>
            <ul className="space-y-3">
              {theirLifelines.map(({ item, open }) => (
                <WrittenLifelineCard key={item.leader.memberId} group={item} open={open} data={data} links={links} changeLifeline={changeLifeline} change={change} />
              ))}
            </ul>
          </section>
        )}
        {groups.length > 0 && (
          <section aria-labelledby="names-disciplers">
            <h2 id="names-disciplers" className="title-lg mb-3">
              Disciplers
            </h2>
            <MinorsToo names={groups.flatMap((group) => group.names)} className="-mt-1.5 mb-3" />
            <ul className="space-y-3">
              {groups.map(({ discipler, names }) => {
                const theirs = walkingWith(data, discipler.memberId)
                return (
                  <li key={discipler.memberId} className="panel overflow-hidden">
                    <div className="border-b-2 border-foreground bg-secondary px-3.5 py-2.5">
                      <PersonLine person={discipler} detail={theirs.length > 0 ? `Disciples ${theNames(theirs)}` : "No disciples yet"} />
                    </div>
                    <NameRows names={names} data={data} links={links} />
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {questions.length > 0 && (
          <section aria-labelledby="names-which">
            <h2 id="names-which" className="title-lg mb-3">
              Who do they mean?
            </h2>
            <ul className="space-y-3">
              {questions.map(({ item, open }) => (
                <WhichOne key={keyOf(item)} name={item} open={open} data={data} links={links} />
              ))}
            </ul>
          </section>
        )}
        {riddles.length > 0 && (
          <Disclosure title="Names we couldn't tell" detail={unknown.length} defaultOpen={left === 0} className="border-t-2 border-foreground pt-2">
            <p className="mb-3 text-[0.9375rem] text-muted-foreground">
              They may be from another church, or spelled another way. If you know who it is, open the page and choose there. Tap Nobody to take the name
              off their profile.
            </p>
            <ul className="panel divide-y-2 divide-muted overflow-hidden">
              {riddles.map(({ item, open }) => (
                <CantTell key={keyOf(item)} name={item} open={open} links={links} />
              ))}
            </ul>
          </Disclosure>
        )}
        {seen + riddles.length === 0 && <Empty title="Nothing to connect">When someone types a name on their profile, it shows up here.</Empty>}
      </div>
    </div>
  )
}

/** It fits nobody on file, or too many of them. */
function CantTell({ name, open, links }: { name: WrittenName; open: boolean; links: Links }) {
  const { nobody, undo, first } = useAnswer(name, links)
  const { writer, people } = name
  const maybe = people.slice(0, 3).map(({ firstName, lastName }) => `${firstName} ${lastName}`)
  return (
    <li className="flex flex-wrap items-center justify-end gap-x-1 pr-2 hover:bg-secondary">
      <Link href={personHref(writer.memberId, "names")} prefetch={false} className="block min-w-[min(12rem,100%)] flex-1 break-words py-3 pl-3.5 pr-1 text-[0.9375rem] -outline-offset-4">
        <strong className="font-extrabold">{callName(writer)}</strong> <Wrote name={name} />
        <span className="block text-sm text-muted-foreground">{!open ? REMOVED : maybe.length === 0 ? "Nobody on file fits" : `Could be ${maybe.join(" or ")}`}</span>
      </Link>
      {open ? (
        <Button key="nobody" ref={first} variant="ghost" size="sm" className="px-2 underline underline-offset-4" onClick={nobody} aria-label={`Nobody: ${callName(writer)}`}>
          Nobody
        </Button>
      ) : (
        undo && <Undo key="undo" label={`Undo: ${callName(writer)}`} onClick={undo} />
      )}
    </li>
  )
}

/** On Mine: the people who wrote this leader's name as their Lifeline leader. */
export function MyWrittenLifeline({
  data,
  links,
  changeLifeline,
  change,
}: {
  data: DisciplesResponse
  links: Links
  changeLifeline: ChangeLifeline
  change: (apply: Change) => void
}) {
  const { memberId } = useConsole()
  const mine = sortOut(data, memberId).lifelines.filter((group) => group.leader.memberId === memberId)
  const [group] = useSeen(mine, (one) => one.leader.memberId)
  if (!group) return null
  return (
    <ul>
      <WrittenLifelineCard group={group.item} open={group.open} data={data} links={links} changeLifeline={changeLifeline} change={change} />
    </ul>
  )
}

/** On Mine: the ones about this leader, where it's quickest to say yes. `hoping` for those they hope to disciple. */
export function NamesAboutMe({ data, links, hoping = false }: { data: DisciplesResponse; links: Links; hoping?: boolean }) {
  const { memberId } = useConsole()
  const mine = sortOut(data, memberId).sure.filter((name) => (name.as === "prospect") === hoping && pairOf(name, name.people[0]).discipler.memberId === memberId)
  const names = useSeen(mine, keyOf)
  if (names.length === 0) return null
  const byMe = names.filter(({ item }) => item.writer.memberId === memberId).length
  const where = byMe === names.length ? "You wrote these names on your profile." : byMe === 0 ? "They wrote your name on their profiles." : "From what you and they wrote on your profiles."
  return (
    <section aria-labelledby={hoping ? "i-hope" : "about-me"} className="panel overflow-hidden">
      <div className="border-b-2 border-foreground bg-secondary px-4 py-3">
        <h2 id={hoping ? "i-hope" : "about-me"} className="title-md">
          {hoping ? "You wrote these names" : "Do you disciple them?"}
        </h2>
        <p className="text-[0.9375rem] leading-snug">{hoping ? "On your profile, as people you hope to disciple." : where}</p>
        {!hoping && <MinorsToo names={names} className="mt-1.5" />}
      </div>
      <NameRows names={names} data={data} links={links} />
    </section>
  )
}

/** Said once for all of them. A line that comes up under each yes would push the next one away. */
function MinorsToo({ names, className }: { names: Seen; className: string }) {
  const minors = names.some(({ item }) => item.as !== "prospect" && pairOf(item, item.people[0]).disciple.minor)
  if (!minors) return null
  return (
    <p className={cn("text-[0.9375rem] leading-snug", className)}>
      Some are under 18, or have no birthday on file. Make sure a parent knows, and meet where other people are around.
    </p>
  )
}
