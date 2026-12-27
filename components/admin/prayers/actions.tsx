"use client"

import { useState } from "react"
import { GrowingTextarea } from "@/components/admin/studies/growing-textarea"
import type { Decision, Part, Prayers } from "@/components/admin/prayers/use-prayers"
import { WhoToCall } from "@/components/public/study/something-serious"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Field } from "@/components/ui/field"
import { Sheet } from "@/components/ui/sheet"
import { problemWith, tidy } from "@/lib/prayer-words"
import type { LeaderPrayer } from "@/lib/prayer-types"

/** What can be done with these words, whether they're being read for the first time or again. */
export function useActions({
  prayer,
  parts,
  prayers: { decide, remove },
  onDone,
}: {
  prayer: LeaderPrayer
  parts: Part[]
  prayers: Pick<Prayers, "decide" | "remove">
  /** Something was decided. */
  onDone?: () => void
}) {
  const [open, setOpen] = useState<"name" | "serious" | null>(null)
  const ids = parts.map((part) => part.id)
  const isAboutUpdates = !ids.includes(prayer.id)
  function place(to: Omit<Decision, "parts">, said: string) {
    setOpen(null)
    void decide(prayer, { parts: ids, ...to }, said)
    onDone?.()
  }
  // What the phone hears is about the whole prayer. Reading an update doesn't take back what it was told before.
  const reason = isAboutUpdates ? prayer.reason : null

  return {
    /** Only what was meant for everyone, and an update only where its prayer is. */
    canGoOnTheWall: prayer.audience === "everyone" && (!isAboutUpdates || prayer.place === "wall"),
    toTheWall: () => place({ place: "wall", reason }, "On the wall"),
    toTheLeaders: () => place({ place: "leaders", reason }, "Kept with the leaders"),
    /** It stays where it is, and the phone that wrote it no longer shows where to get help. */
    notSerious: () => place({ place: prayer.place, reason: null }, "Not marked as serious anymore"),
    takeOutAName: () => setOpen("name"),
    soundsSerious: () => setOpen("serious"),
    delete() {
      remove(isAboutUpdates ? { prayers: [], updates: ids, was: parts[0].place } : { prayers: [prayer.id], updates: [], was: prayer.place }, "Deleted")
      onDone?.()
    },
    /** A question is open on top. */
    asking: open !== null,
    sheets: (
      <>
        {open === "name" && (
          <TakeOutAName
            parts={parts}
            onClose={() => setOpen(null)}
            onWall={(words) => place({ place: "wall", reason: words && !isAboutUpdates ? "names" : reason, words }, "On the wall")}
            onKeep={() => place({ place: "leaders", reason: isAboutUpdates ? reason : "names" }, "Kept with the leaders")}
          />
        )}
        {open === "serious" && <SoundsSerious onClose={() => setOpen(null)} onYes={() => place({ place: "leaders", reason: "help" }, "Marked as serious")} />}
      </>
    ),
  }
}

/** The words in a box. They're someone's own, so only the name goes. */
function TakeOutAName({
  parts,
  onClose,
  onWall,
  onKeep,
}: {
  parts: Part[]
  onClose: () => void
  onWall: (words?: Record<string, string>) => void
  onKeep: () => void
}) {
  const [words, setWords] = useState(() => Object.fromEntries(parts.map((part) => [part.id, part.words])))
  const [tried, setTried] = useState(false)
  const problems = Object.fromEntries(parts.map(({ id }) => [id, problemWith(tidy(words[id]))]))

  function save(event: React.FormEvent) {
    event.preventDefault()
    setTried(true)
    if (Object.values(problems).some(Boolean)) return
    const changed = parts.some(({ id, words: before }) => tidy(words[id]) !== before)
    onWall(changed ? words : undefined)
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Take out a name"
      description="Take it out, or write “a friend” or “someone I know”. Change nothing else: these are somebody's own words."
    >
      <form onSubmit={save} className="space-y-4">
        {parts.map(({ id }, i) => (
          <Field key={id} label={parts.length === 1 ? "The words" : i === 0 ? "The prayer" : "What they added"} error={tried ? problems[id] : null}>
            <GrowingTextarea value={words[id]} onChange={(event) => setWords({ ...words, [id]: event.target.value })} className="text-lg leading-relaxed" />
          </Field>
        ))}
        <Button type="submit" className="w-full" size="lg">
          Put it on the wall
        </Button>
        <Button variant="outline" className="w-full whitespace-normal" onClick={onKeep}>
          It&apos;s all about them, so keep it with us
        </Button>
      </form>
    </Sheet>
  )
}

/** Nobody can go to whoever wrote it. What a leader can do instead. */
export function WhatYouCanDo() {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-foreground">
      <li>
        <strong className="font-extrabold">Tell your pastor today</strong>, in person or in a call. If it&apos;s about a pastor or a leader, tell
        someone else you trust.
      </li>
      <li>
        <strong className="font-extrabold">Say it from the front</strong>, without the words they used: &ldquo;If something is too heavy to carry
        alone, come to one of us. You&apos;re not in trouble.&rdquo;
      </li>
      <li>
        <strong className="font-extrabold">Look after everyone</strong> when you&apos;re together. Ask how they are, and wait for the answer. Please
        don&apos;t guess who it was.
      </li>
    </ul>
  )
}

function SoundsSerious({ onClose, onYes }: { onClose: () => void; onYes: () => void }) {
  return (
    <Sheet
      open
      onClose={onClose}
      title="This sounds serious"
      footer={
        <Button size="lg" className="w-full" onClick={onYes}>
          Show them where to get help
        </Button>
      }
    >
      <div className="space-y-4 text-[1.0625rem] leading-relaxed">
        <p>
          It stays off the wall, and the phone that wrote it will show who to call and ask them to come to one of us. That&apos;s the only way to answer
          them, because nobody can know who it is.
        </p>
        <h3 className="title-md">What you can do</h3>
        <WhatYouCanDo />
        <Disclosure title="Who to call" className="border-t-2 border-muted pt-1">
          <WhoToCall />
        </Disclosure>
      </div>
    </Sheet>
  )
}

/** For words that have a place already: a prayer, or one of its updates. Everything else that can be done with them. */
export function ChangeSheet({ prayer, part, prayers, onClose }: { prayer: LeaderPrayer; part: Part; prayers: Prayers; onClose: () => void }) {
  const actions = useActions({ prayer, parts: [part], prayers, onDone: onClose })
  const isSerious = part.id === prayer.id && prayer.reason === "help"
  const choices: [label: string, act: () => void, offered: boolean][] = [
    ["Put it on the wall", actions.toTheWall, actions.canGoOnTheWall && part.place !== "wall"],
    ["Take out a name", actions.takeOutAName, actions.canGoOnTheWall],
    ["Take it off the wall, and keep it with us", actions.toTheLeaders, part.place === "wall"],
    ["This sounds serious", actions.soundsSerious, !isSerious && !prayer.fromLeaders],
    ["It isn't serious after all", actions.notSerious, isSerious],
    ["Delete", actions.delete, true],
  ]
  return (
    <>
      <Sheet open={!actions.asking} onClose={onClose} title="What do you want to do with it?" size="sm">
        <ul className="space-y-2.5">
          {choices.map(
            ([label, act, offered]) =>
              offered && (
                <li key={label}>
                  <Button variant="outline" size="lg" className="w-full whitespace-normal" onClick={act}>
                    {label}
                  </Button>
                </li>
              ),
          )}
        </ul>
      </Sheet>
      {actions.sheets}
    </>
  )
}
