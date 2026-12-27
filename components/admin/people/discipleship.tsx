"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useConsole } from "@/components/admin/console"
import { mayChange, personIn } from "@/components/admin/disciples/changes"
import { DisciplerFor, LifelineFor } from "@/components/admin/disciples/choose"
import { LastTimes } from "@/components/admin/disciples/last-times"
import { lifelineHref } from "@/components/admin/disciples/lifeline-card"
import { MetRow } from "@/components/admin/disciples/met-row"
import { useDisciples } from "@/components/admin/disciples/use-disciples"
import { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { useLinks } from "@/components/admin/disciples/use-links"
import { useWeMet } from "@/components/admin/disciples/use-we-met"
import { andList, onDay } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { stillOnlyWritten } from "@/components/admin/people/still-only-written"
import { Talks } from "@/components/admin/people/talks"
import { callName, Chevron } from "@/components/admin/person-line"
import { useHearTalks, useSay } from "@/components/admin/talking"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import type { DisciplesResponse, MetInWords, PersonDetail, PersonDiscipling } from "@/lib/api-types"
import { disciplingOf, inWords, leads, ROLES } from "@/lib/discipling-rules"
import { manilaDay } from "@/lib/manila"

const AT_FIRST = 3

const nameIn = (data: DisciplesResponse) => (memberId: string) => {
  const person = personIn(data, memberId)
  return person && `${person.firstName} ${person.lastName}`
}

/** Who disciples them, their Lifeline, and when they last met with anyone. */
export function Discipleship({
  id,
  detail,
  discipling,
  setDetail,
}: {
  id: string
  detail: PersonDetail
  discipling: PersonDiscipling
  setDetail: React.Dispatch<React.SetStateAction<PersonDetail | null>>
}) {
  const router = useRouter()
  const { memberId: me } = useConsole()
  const [choosing, setChoosing] = useState<"discipler" | "lifeline" | null>(null)
  // Everyone, to choose from. Until it's here, what came with their record is shown.
  const disciples = useDisciples()
  const links = useLinks(disciples)
  const changeLifeline = useLifelines(disciples)
  const weMet = useWeMet(disciples, (meetingId, met) =>
    setDetail((now) => {
      if (!now?.discipling) return now
      const others = now.discipling.met.filter((one) => one.id !== meetingId)
      const here = met?.people.includes(id) ? [inWords(met, disciples.data!, nameIn(disciples.data!))] : []
      return { ...now, discipling: { ...now.discipling, met: [...here, ...others].sort((a, b) => b.day.localeCompare(a.day)) } }
    }),
  )

  const { data } = disciples
  const person = data && personIn(data, id)
  const setTalks = (change: (talks: PersonDetail["talks"]) => PersonDetail["talks"]) => setDetail((now) => now && { ...now, talks: change(now.talks) })
  const say = useSay()
  useHearTalks({
    noted: ({ id: talkId, person: whom, how, day }) => {
      if (whom.memberId !== id) return
      const by = { memberId: me, name: (data && nameIn(data)(me)) ?? "" }
      setTalks((talks) => [{ id: talkId, how, day, by }, ...talks.filter((one) => one.id !== talkId)].sort((a, b) => b.day.localeCompare(a.day)))
    },
    gone: ({ id: talkId }) => setTalks((talks) => talks.filter((one) => one.id !== talkId)),
  })
  const now = person ? disciplingOf(id, { ...data!, met: [] }, nameIn(data!)) : discipling
  const { discipler, hopedBy } = now
  const lifelines = now.lifelines.filter((one) => one.active)
  // With everyone comes what they typed, without what a leader has just said is nobody.
  const typed = person && { discipler_name: person.wrote.discipler, lifeline_leader: person.wrote.lifelineLeader }
  const wrote = stillOnlyWritten({ ...detail.member, ...typed }, now)
  const isMe = id === me
  // Nobody is told that someone hopes to disciple them, and leaders are somebody's hope too.
  const hoping = isMe ? [] : [...hopedBy].sort((a, b) => Number(b.memberId === me) - Number(a.memberId === me))
  const you = (one: { memberId: string; name: string }) => (one.memberId === me ? "You" : one.name)
  /** For a name that's nobody, or not anymore. */
  const remove = (as: "discipler" | "lifeline leader") => (person ? (typed: string) => void links.forget([{ writer: person, as, typed }]) : undefined)

  return (
    <section aria-labelledby="discipleship" className="panel p-4 sm:p-5">
      <h2 id="discipleship" className="title-lg">
        Discipleship
      </h2>

      <Part
        title={discipler ? "Discipler" : "No discipler yet"}
        action={discipler && <Quiet label="Change their discipler" onClick={() => setChoosing("discipler")}>Change</Quiet>}
      >
        {discipler ? (
          <GoTo href={personHref(discipler.memberId)}>{you(discipler)}</GoTo>
        ) : (
          <>
            <Wrote isMe={isMe} onRemove={remove("discipler")}>{wrote.discipler}</Wrote>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {!isMe && (
                <Button
                  size="sm"
                  // Without everyone's names there is nothing to save it with, and the sheet says why.
                  onClick={() => (person ? void links.give(personIn(data!, me)!, person) : setChoosing("discipler"))}
                >
                  I&apos;ll disciple them
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setChoosing("discipler")} aria-haspopup="dialog">
                {isMe ? "Choose someone" : "Someone else"}
              </Button>
            </div>
          </>
        )}
        {hoping.length > 0 && (
          <p className="mt-2 text-[0.9375rem] text-muted-foreground">
            {andList(hoping.map(you))} {hoping.length === 1 && hoping[0].memberId !== me ? "hopes" : "hope"} to disciple them. Only leaders see this.
          </p>
        )}
      </Part>

      <Part
        title={lifelines.length > 0 ? "Lifeline" : "Not in a Lifeline yet"}
        action={lifelines.length > 0 && <Quiet label="Add them to another Lifeline" onClick={() => setChoosing("lifeline")}>Add another</Quiet>}
      >
        {lifelines.length > 0 ? (
          lifelines.map(({ id: lifelineId, name, role }) => (
            <GoTo key={lifelineId} href={lifelineHref(lifelineId)}>
              {name} {leads(role) && <Tag tone="cream">{ROLES[role]}</Tag>}
            </GoTo>
          ))
        ) : (
          <>
            <Wrote isMe={isMe} what={`as ${isMe ? "your" : "their"} Lifeline leader`} onRemove={remove("lifeline leader")}>{wrote.lifelineLeader}</Wrote>
            <Button size="sm" variant="outline" className="mt-2.5" onClick={() => setChoosing("lifeline")} aria-haspopup="dialog">
              Add to a Lifeline
            </Button>
          </>
        )}
        <Wrote isMe={isMe} what="as Lifeline co-leaders">{wrote.coLeaders}</Wrote>
        <Wrote isMe={isMe} what="as Lifeline members">{wrote.lifelineMembers}</Wrote>
      </Part>

      {(now.disciples.length > 0 || wrote.disciples) && (
        <Part title={`${isMe ? "Your" : "Their"} ${now.disciples.length === 1 ? "disciple" : "disciples"}`}>
          {now.disciples.map((one) => (
            <GoTo key={one.memberId} href={personHref(one.memberId)}>
              {you(one)}
            </GoTo>
          ))}
          <Wrote isMe={isMe}>{wrote.disciples}</Wrote>
        </Part>
      )}
      {(now.hopesFor.length > 0 || wrote.hopesFor) && (
        <Part title="Hoping to disciple">
          {now.hopesFor.map((one) => (
            <GoTo key={one.memberId} href={personHref(one.memberId)}>
              {you(one)}
            </GoTo>
          ))}
          <Wrote isMe={isMe}>{wrote.hopesFor}</Wrote>
        </Part>
      )}

      {person && (
        <Part title="Keeping in touch">
          <LastTimes person={person} data={data!} me={me} className="mt-1.5" />
          {!isMe && (
            <Button className="mt-3 w-full" variant="outline" onClick={() => void say(person)}>
              We talked
            </Button>
          )}
          <Talks
            talks={detail.talks}
            onChange={(talks, saved) => {
              setTalks(() => talks)
              // What came before the one that went, only the server knows.
              if (saved) void disciples.reload()
            }}
          />
        </Part>
      )}

      <Part title={isMe ? "When you met" : "When they met"}>
        <Meetings met={discipling.met} me={me} onChange={(met) => weMet.open({ earlier: met })} />
        {!isMe && (
          <Button className="mt-2.5 w-full" variant="outline" onClick={() => weMet.open({ personId: id })} aria-haspopup="dialog">
            We met
          </Button>
        )}
      </Part>

      {choosing && !person && (
        <Sheet open onClose={() => setChoosing(null)} title={choosing === "discipler" ? "Choose a discipler" : "Choose a Lifeline"}>
          {disciples.error ? <LoadError message={disciples.error} onRetry={disciples.reload} /> : <Loading label="Loading everyone" />}
        </Sheet>
      )}
      {choosing === "discipler" && person && (
        <DisciplerFor
          data={data!}
          person={person}
          onClose={() => setChoosing(null)}
          onPick={(next) => {
            setChoosing(null)
            void links.give(next, person)
          }}
          onNobody={() => {
            setChoosing(null)
            void links.release(person)
          }}
        />
      )}
      {choosing === "lifeline" && person && (
        <LifelineFor
          data={data!}
          person={person}
          onClose={() => setChoosing(null)}
          onStart={() => router.push("/admin/disciples?view=lifelines")}
          onPick={(lifeline) => {
            setChoosing(null)
            void changeLifeline(lifeline, { join: [{ memberId: id, role: "member" }] }, `${callName(person)} is in ${lifeline.name} now`)
          }}
        />
      )}
      {weMet.sheet}
      {links.confirmDialog}
    </section>
  )
}

function Part({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-3.5 border-t-2 border-muted pt-3 first-of-type:border-t-0 first-of-type:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="text-[0.9375rem] font-bold text-muted-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  )
}

function Quiet({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="link" size="sm" className="-my-2 shrink-0 px-0" onClick={onClick} aria-haspopup="dialog" aria-label={label}>
      {children}
    </Button>
  )
}

function GoTo({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-[1.0625rem] font-extrabold leading-tight hover:bg-secondary">
      <span className="min-w-0 break-words">{children}</span>
      <Chevron />
    </Link>
  )
}

/** Their own words, marked as theirs. */
function Wrote({ children, isMe, what, onRemove }: { children: string | null; isMe: boolean; what?: string; onRemove?: (typed: string) => void }) {
  if (!children) return null
  return (
    <p className="break-words text-[0.9375rem]">
      {isMe ? "You" : "They"} wrote: &quot;{children.split(/\s*\n\s*/).join(", ")}&quot;{what && ` ${what}`}
      {onRemove && (
        <Button variant="link" size="sm" className="-my-2 ml-3 px-0" onClick={() => onRemove(children)} aria-label={`Remove "${children}"`}>
          Remove
        </Button>
      )}
    </p>
  )
}

/** The latest times, with what they read. For a new discipler, that's where to go on from. */
function Meetings({ met, me, onChange }: { met: MetInWords[]; me: string; onChange: (met: MetInWords) => void }) {
  const { isAdmin } = useConsole()
  const [all, setAll] = useState(false)
  const today = manilaDay()
  if (met.length === 0) return <p className="mt-1 font-bold">No record yet</p>
  return (
    <>
      <ul>
        {(all ? met : met.slice(0, AT_FIRST)).map((one) => {
          const day = onDay(one.day, today)
          return (
            <li key={one.id} className="py-2">
              <MetRow
                day={day}
                beside={one.lifeline ? `at ${one.lifeline}` : one.leader && `with ${one.ledBy === me ? "you" : one.leader}`}
                study={one.study}
                passage={one.what}
                // A Lifeline's evening is about everyone who was there, so that one is put right on its own page.
                action={
                  !one.lifelineId &&
                  mayChange(one, { memberId: me, isAdmin }) && (
                    <Quiet label={`Change ${day}`} onClick={() => onChange(one)}>
                      Change
                    </Quiet>
                  )
                }
              />
            </li>
          )
        })}
      </ul>
      {met.length > AT_FIRST && !all && (
        <Button variant="ghost" size="sm" className="-ml-2 px-2 underline underline-offset-4" onClick={() => setAll(true)}>
          Show all {met.length}
        </Button>
      )}
    </>
  )
}
