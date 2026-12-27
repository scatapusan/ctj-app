"use client"

import { useEffect, useRef, useState } from "react"
import { GetHelp } from "@/components/public/pray/get-help"
import { numberFor, sendOnce, sendPrayer, withoutName } from "@/components/public/pray/on-this-phone"
import { NOTHING_CHOSEN, SeriousChoices, WhatLeadersCanDo } from "@/components/public/pray/serious-choices"
import { WordsForm } from "@/components/public/pray/words-form"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { PrayerKey } from "@/lib/prayer-types"
import { saysHowToReachThem } from "@/lib/prayer-words"
import { soundsSerious } from "@/lib/sounds-serious"
import { useDraft } from "@/lib/use-draft"

/** It's the same sheet, still scrolled down to where they tapped Send. 911 is above that. */
function FromTheTop() {
  const mark = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const body = mark.current?.closest("[data-sheet-body]")
    if (body) body.scrollTop = 0
  }, [])
  return <span ref={mark} />
}

/** What there is to say, so that whoever is shy only has to send it. */
const THANK_YOU = "Thank you for praying!"

/** News about a prayer that was written here, or that God answered it. */
export function UpdateSheet({
  prayer,
  answered,
  forLeaders,
  onClose,
  onSent,
}: {
  prayer: PrayerKey
  answered: boolean
  /** Only the leaders see the prayer, so only they see this. */
  forLeaders: boolean
  onClose: () => void
  /** `quietly` when they've been thanked already. */
  onSent: (how?: { quietly: boolean }) => void
}) {
  const [blank] = useState(() => ({ id: newId(), key: newId(), words: answered ? THANK_YOU : "", ...NOTHING_CHOSEN }))
  const { value: draft, change, clear } = useDraft(`ctj-pray-${answered ? "answer" : "update"}-${prayer.id}`, blank)

  // What they didn't send stays for when they come back to it, unless it's something that nobody else should find.
  const typed = useRef(draft.words)
  useEffect(() => {
    typed.current = draft.words
  }, [draft.words])
  useEffect(
    () => () => {
      if (soundsSerious(typed.current)) clear()
    },
    [clear],
  )

  /** It sounded serious, so the numbers stay up until they put them away. */
  const [toldUs, setToldUs] = useState<{ words: string; here: boolean; wall: boolean } | null>(null)

  async function send(words: string, serious: boolean) {
    const onTheWall = !serious || (draft.everyoneAnyway && !forLeaders)
    if (onTheWall) {
      const body = { prayerId: prayer.id, key: prayer.key, phone: numberFor(manilaDay()), words, answered, toLeaders: forLeaders }
      await sendOnce(
        { id: draft.id, key: prayer.key },
        ({ id }) => withoutName("update", { ...body, id }),
        ({ id }) => change({ id }),
      )
    } else {
      // Under their prayer, whoever opens "Yours" on this phone would read it. By itself it's between them and the leaders.
      await sendPrayer(draft, { kind: "ask", words, audience: "leaders", remembered: draft.rememberedAnyway }, change)
    }
    clear()
    if (serious) setToldUs({ words, here: onTheWall || draft.rememberedAnyway, wall: onTheWall })
    else onSent()
  }

  if (toldUs !== null) {
    return (
      <Sheet open onClose={() => onSent({ quietly: true })} title="Thank you for telling us">
        <FromTheTop />
        <GetHelp words={toldUs.words}>
          <WhatLeadersCanDo reachable={!toldUs.wall && saysHowToReachThem(toldUs.words)} />
          <p>{toldUs.here ? "It's on this phone, under “Yours”. You can take it down there." : "It isn't kept on this phone."}</p>
        </GetHelp>
        <Button variant="outline" size="lg" className="mt-5 w-full" onClick={() => onSent({ quietly: true })}>
          Done
        </Button>
      </Sheet>
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={answered ? "God answered!" : "Add an update"}
      description={
        forLeaders
          ? `${answered ? "Tell our leaders, so they can thank God with you." : "Our leaders would love to know."} Nobody else will see it.`
          : `${answered ? "Tell everyone who prayed, so they can thank God with you." : "People who prayed would love to know."} A leader reads it first.`
      }
    >
      <WordsForm
        label={answered ? "What happened?" : "How is it going?"}
        words={draft.words}
        onWords={(words) => change({ words })}
        onSend={send}
        beforeSerious={<SeriousChoices value={draft} onChange={change} wall={forLeaders ? null : "update"} />}
        seriousOnWall={!forLeaders && draft.everyoneAnyway}
        onlyLeaders={forLeaders}
        after={<p className="text-center text-[0.9375rem] text-muted-foreground">Whoever uses this phone can find it under “Yours”.</p>}
      />
    </Sheet>
  )
}
