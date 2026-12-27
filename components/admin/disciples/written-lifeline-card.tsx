"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useConsole } from "@/components/admin/console"
import { personIn, type Change } from "@/components/admin/disciples/changes"
import { lifelineHref } from "@/components/admin/disciples/lifeline-card"
import { LifelineForm } from "@/components/admin/disciples/lifeline-form"
import { Done, Quiet, REMOVED } from "@/components/admin/disciples/name-rows"
import type { useLifelines } from "@/components/admin/disciples/use-lifelines"
import type { Undo, useLinks } from "@/components/admin/disciples/use-links"
import { andList, theNames } from "@/components/admin/disciples/words"
import type { WrittenLifeline } from "@/components/admin/disciples/written-names"
import { callName, PersonLine } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import type { DisciplesResponse } from "@/lib/api-types"
import { cn } from "@/lib/utils"

const addWords = (count: number) => (count === 1 ? "Add them" : count === 2 ? "Add both" : `Add all ${count}`)

/** Everyone who wrote the same leader's name: put them in their Lifeline, or start it with them. */
export function WrittenLifelineCard({
  group: { leader, people, names, leading },
  open,
  data,
  links,
  changeLifeline,
  change,
}: {
  group: WrittenLifeline
  open: boolean
  data: DisciplesResponse
  links: ReturnType<typeof useLinks>
  changeLifeline: ReturnType<typeof useLifelines>
  change: (apply: Change) => void
}) {
  const router = useRouter()
  const { memberId } = useConsole()
  const [starting, setStarting] = useState(false)
  const [into, setInto] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ undo: Undo } | null>(null)
  const isMe = leader.memberId === memberId
  const joined = removed ? undefined : data.lifelines.find((one) => one.id === into)
  const members = people.map((person) => ({ memberId: person.memberId, role: "member" as const }))

  return (
    <li className={cn("rounded-xl border-2 border-foreground bg-card p-3.5", open && "border-dashed")}>
      {!isMe && (
        <div className="mb-2.5">
          <PersonLine person={leader} detail={leading.length > 0 ? `Leads ${andList(leading.map((one) => one.name))}` : "No Lifeline on file yet"} />
        </div>
      )}
      <p className={cn("break-words", isMe ? "text-[1.0625rem]" : "text-[0.9375rem]")}>
        {people.length > 0 ? (
          <>
            <strong className="font-extrabold">{theNames(people)}</strong> wrote {isMe ? "you" : "them"} as their Lifeline leader.
          </>
        ) : (
          `${isMe ? "You" : callName(leader)} wrote that ${isMe ? "you" : "they"} lead a Lifeline.`
        )}
      </p>
      {!open ? (
        <Done onUndo={joined ? () => void changeLifeline(joined, { leave: people.map((person) => person.memberId) }) : removed?.undo}>
          {joined ? `In ${joined.name}` : !removed ? "Connected" : names.length > 1 ? "Names removed" : REMOVED}
        </Done>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
          {leading.map((lifeline) => (
            <Button
              key={lifeline.id}
              size="sm"
              className="h-auto max-w-full whitespace-normal py-2"
              onClick={() => {
                setInto(lifeline.id)
                void changeLifeline(lifeline, { join: members })
              }}
            >
              {addWords(people.length)} to {lifeline.name}
            </Button>
          ))}
          {leading.length === 0 && (
            <Button size="sm" onClick={() => setStarting(true)} aria-haspopup="dialog">
              Start {isMe ? "your" : "their"} Lifeline
            </Button>
          )}
          <Quiet
            aria-label={`Not anymore: ${callName(leader)}`}
            onClick={() => void links.forget(names, { onShown: (undo) => setRemoved(undo && { undo }) })}
          >
            Not anymore
          </Quiet>
        </div>
      )}
      {starting && (
        <LifelineForm
          data={data}
          change={change}
          leader={personIn(data, leader.memberId)!}
          people={people}
          onClose={() => setStarting(false)}
          onSaved={(id) => {
            setStarting(false)
            router.push(lifelineHref(id))
          }}
        />
      )}
    </li>
  )
}
