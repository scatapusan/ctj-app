"use client"

import { useMemo, useState } from "react"
import { BigScreen } from "@/components/admin/games/big-screen"
import { BRACKET_LABEL, groupsAsText, withNames, type NamedGroup, type RoomPerson } from "@/components/admin/games/room"
import { useSaved } from "@/components/admin/games/use-saved"
import { useOpened } from "@/components/admin/use-opened"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { SwitchRow } from "@/components/ui/switch"
import { Tag } from "@/components/ui/tag"
import type { ConsoleEvent } from "@/lib/api-types"
import {
  addArrivals,
  FEWEST_FOR_GROUPS,
  makeGroups,
  notInGroups,
  shuffled,
  type Group,
  type GroupRules,
} from "@/lib/groups"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

const SMALLEST = 3
const LARGEST = 15

interface SavedGroups extends Omit<GroupRules, "size"> {
  /** Null until a leader picks one. */
  size: number | null
  groups: Group[]
  /** Came in after the groups were made, so their leader can say hello. */
  added: string[]
}

const START: SavedGroups = { size: null, apart: true, leaderEach: true, groups: [], added: [] }

/** Sevens, or in a small room whatever still makes two groups. */
const sizeFor = (people: number) => Math.max(SMALLEST, Math.min(7, Math.floor(people / 2)))

export function GroupMaker({ event, room }: { event: ConsoleEvent; room: RoomPerson[] }) {
  const [saved, save] = useSaved<SavedGroups>(`ctj-groups-${event.id}`, START)
  const [placed, setPlaced] = useState<string | null>(null)
  const big = useOpened("big")
  const { groups, added } = saved
  const made = groups.length > 0
  const named = useMemo(() => withNames(groups, room), [groups, room])
  const late = made ? notInGroups(groups, room) : []
  const rules: GroupRules = { size: saved.size ?? sizeFor(room.length), apart: saved.apart, leaderEach: saved.leaderEach }

  if (!made && room.length < FEWEST_FOR_GROUPS) {
    return (
      <Empty title="Not enough people yet for groups">
        Stay together. Once {FEWEST_FOR_GROUPS} people are here you can split up.
      </Empty>
    )
  }

  function make() {
    save({ ...saved, groups: makeGroups(room, rules, shuffled), added: [] })
    setPlaced(null)
    if (made) {
      toast.info("Shuffled again", { action: { label: "Undo", onClick: () => save(saved) } })
    }
  }

  function addLate() {
    const next = addArrivals(groups, room, saved)
    save({ ...saved, groups: next, added: [...added, ...late.map((person) => person.id)] })
    const places = withNames(next, room).flatMap(({ name, people }) =>
      people.filter((person) => late.includes(person)).map((person) => `${person.name} to ${name}`),
    )
    setPlaced(places.join(", "))
  }

  async function copy() {
    if (await copyText(groupsAsText(event.name, named))) toast.success("Copied. Paste it in the group chat.")
    else toast.error("Couldn't copy the groups", { description: "Use Show big, and let people take a photo of it." })
  }

  const picker = <Rules rules={rules} room={room} onChange={(change) => save({ ...saved, ...change })} />

  return (
    <div className="gap-6 space-y-5 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:space-y-0">
      <section aria-label="How to split up" className={cn("panel p-4", made && "py-2 lg:py-4")}>
        {made ? <Disclosure title="Size and rules">{picker}</Disclosure> : picker}
        {/* Once there are groups, a big yellow button that throws them away is the wrong thing to offer first. */}
        <Button
          size={made ? "default" : "xl"}
          variant={made ? "outline" : "default"}
          onClick={make}
          className={cn("w-full", made ? "mb-2 mt-2 lg:mb-0" : "mt-4")}
        >
          {made ? "Shuffle again" : "Make groups"}
        </Button>
      </section>

      {made ? (
        <section aria-label="The groups" className="space-y-4">
          <div className="grid grid-cols-two gap-2.5 sm:flex">
            <Button onClick={() => big.open("groups")}>Show big</Button>
            <Button variant="outline" onClick={copy} className="px-3 sm:px-5">
              Copy for chat
            </Button>
          </div>
          <div role="status">
            {late.length === 0 && placed && <p className="rounded-xl bg-secondary px-4 py-3 text-[0.9375rem] font-bold">Added {placed}.</p>}
            {late.length > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed border-edge bg-card py-2 pl-4 pr-2">
                <p className="font-bold">
                  {late.length === 1 ? `${late[0].name} just came in.` : `${late.length} more came in.`}
                </p>
                <Button size="sm" variant="outline" onClick={addLate}>
                  {late.length === 1 ? "Add them" : `Add all ${late.length}`}
                </Button>
              </div>
            )}
          </div>
          <ul className="grid grid-cols-two gap-2.5 sm:gap-4 xl:grid-cols-3">
            {named.map((group) => (
              <GroupCard key={group.name} group={group} added={added} />
            ))}
          </ul>
        </section>
      ) : (
        <div className="hidden rounded-2xl border-2 border-dashed border-border px-6 py-20 text-center lg:block">
          <p className="title-md">The groups go here</p>
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">Leaders are listed first. Nothing is saved to anyone&apos;s record.</p>
        </div>
      )}

      <BigScreen open={big.value === "groups" && made} onClose={big.close} title={event.name}>
        <BigGroups groups={named} />
      </BigScreen>
    </div>
  )
}

function Rules({
  rules,
  room,
  onChange,
}: {
  rules: GroupRules
  room: RoomPerson[]
  onChange: (change: Partial<GroupRules>) => void
}) {
  const { size, apart, leaderEach } = rules
  // The real rules with the chance taken out, so what it promises is what comes out.
  const preview = useMemo(() => makeGroups(room, { size, apart, leaderEach }, (items) => [...items]), [room, size, apart, leaderEach])
  const counts = preview.map((group) => group.ids.length)
  const [least, most] = [Math.min(...counts), Math.max(...counts)]
  const leaders = room.filter((person) => person.leader).length
  const led = Math.min(leaders, preview.length)
  const youth = preview.filter((group) => group.bracket === "youth").length
  const others = leaderEach ? room.filter((person) => !person.leader) : room
  const unknown = others.filter((person) => person.bracket === null).length

  return (
    <div className="space-y-3">
      <div role="group" aria-labelledby="group-size">
        <p id="group-size" className="title-md">
          How many in a group?
        </p>
        <div className="mt-2 flex items-center gap-3">
          <StepButton label="Fewer in a group" off={size <= SMALLEST} onClick={() => onChange({ size: size - 1 })}>
            <path d="M3 8h10" />
          </StepButton>
          <output className="w-14 text-center text-[2.5rem] font-black tabular-nums leading-none tracking-[-0.03em]">{size}</output>
          <StepButton label="More in a group" off={size >= LARGEST} onClick={() => onChange({ size: size + 1 })}>
            <path d="M3 8h10M8 3v10" />
          </StepButton>
        </div>
        <p aria-live="polite" className="mt-2.5 text-[0.9375rem] tabular-nums text-muted-foreground">
          {preview.length <= 1
            ? size > SMALLEST && makeGroups(room, { size: SMALLEST, apart, leaderEach }, (items) => [...items]).length > 1
              ? "That puts everyone in one group. Try a smaller number."
              : "Not enough people here yet to make two groups."
            : `Makes ${preview.length} groups${youth > 0 ? `, ${youth} Youth and ${preview.length - youth} YA` : ""}, with ${
                least === most ? least : `${least} ${most - least === 1 ? "or" : "to"} ${most}`
              } people in each.`}
        </p>
      </div>
      <div className="border-t-2 border-muted pt-1">
        <SwitchRow
          label="Keep Youth and YA apart"
          hint={apart ? apartHint(others, youth > 0, unknown) : undefined}
          checked={apart}
          onCheckedChange={(next) => onChange({ apart: next })}
        />
        <SwitchRow
          label="A leader in each group"
          hint={
            leaderEach && led < preview.length
              ? leaders === 0
                ? "No leaders are checked in yet."
                : `Only ${leaders} ${leaders === 1 ? "leader is" : "leaders are"} here, so ${
                    preview.length - led === 1 ? "one group" : `${preview.length - led} groups`
                  } won't have one.`
              : undefined
          }
          checked={leaderEach}
          onCheckedChange={(next) => onChange({ leaderEach: next })}
        />
      </div>
    </div>
  )
}

/** Says so when the switch can't do what it says, instead of quietly mixing people. */
function apartHint(others: RoomPerson[], apart: boolean, unknown: number): string | undefined {
  if (apart) {
    if (unknown === 0) return undefined
    return `${unknown} ${unknown === 1 ? "person has" : "people have"} no birthday saved, so they go with Youth.`
  }
  const ya = others.filter((person) => person.bracket === "ya").length
  if (ya === 0 || ya === others.length) return undefined
  if (ya === 1) return "Only one YA is here, so everyone is mixed for now."
  if (others.length - ya === 1) return "Only one Youth is here, so everyone is mixed for now."
  return "Nobody here has a birthday saved that makes them Youth, so everyone is mixed for now."
}

function StepButton({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="outline" onClick={onClick} disabled={off} aria-label={label} className="size-14 px-0">
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        {children}
      </svg>
    </Button>
  )
}

function GroupCard({ group, added }: { group: NamedGroup; added: string[] }) {
  return (
    <li className="panel overflow-hidden">
      <div className="border-b-2 border-edge bg-secondary px-3 py-2 sm:px-4">
        <h3 className="title-md leading-tight">{group.name}</h3>
        <p className="text-sm font-bold tabular-nums text-muted-foreground">
          {group.bracket && `${BRACKET_LABEL[group.bracket]}, `}
          {group.people.length} people
        </p>
      </div>
      <ul className="space-y-1.5 px-3 py-2.5 sm:px-4">
        {group.people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center gap-x-1.5 text-[1.0625rem] font-bold leading-snug">
            <span className="min-w-0 break-words">{person.name}</span>
            {person.leader && <Tag tone="core">Leader</Tag>}
            {added.includes(person.id) && <Tag tone="new">New</Tag>}
          </li>
        ))}
      </ul>
    </li>
  )
}

/** Read from the back of a room: names as large as the number of groups allows, one row of them or two. */
function BigGroups({ groups }: { groups: NamedGroup[] }) {
  const oneRow = groups.length <= 4
  return (
    <ul
      className="grid gap-4 p-4 sm:grid-cols-2 lg:min-h-full lg:grid-cols-[repeat(var(--columns),minmax(0,1fr))] lg:gap-5 lg:p-6"
      style={{ "--columns": oneRow ? groups.length : Math.ceil(groups.length / 2) } as React.CSSProperties}
    >
      {groups.map((group) => (
        <li key={group.name} className="panel overflow-hidden">
          <h3
            className={cn(
              "border-b-2 border-edge bg-primary text-primary-foreground px-4 py-2 text-[2rem] font-black leading-tight tracking-[-0.02em]",
              oneRow ? "lg:text-[5vh]" : "lg:text-[3.6vh]",
            )}
          >
            {group.name}
          </h3>
          <ul
            className={cn(
              "px-4 py-3 text-[1.75rem] font-extrabold leading-[1.3]",
              oneRow ? "lg:text-[4.4vh]" : "lg:py-2 lg:text-[2.9vh]",
            )}
          >
            {group.people.map((person) => (
              <li key={person.id} className="break-words">
                {person.name}
                {person.leader && <span className="text-[0.7em] font-bold text-accent"> leader</span>}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
