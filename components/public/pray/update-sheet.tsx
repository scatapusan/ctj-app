"use client"

import { useEffect, useRef, useState } from "react"
import { GetHelp } from "@/components/public/pray/get-help"
import { numberFor, sendOnce, withoutName } from "@/components/public/pray/on-this-phone"
import { WordsForm } from "@/components/public/pray/words-form"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { PrayerKey } from "@/lib/prayer-types"
import { soundsSerious } from "@/lib/sounds-serious"
import { useDraft } from "@/lib/use-draft"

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
  const [blank] = useState(() => ({ id: newId(), words: answered ? THANK_YOU : "" }))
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
  const [toldUs, setToldUs] = useState<string | null>(null)

  async function send(words: string, serious: boolean) {
    const body = { prayerId: prayer.id, key: prayer.key, phone: numberFor(manilaDay()), words, answered }
    await sendOnce(
      { id: draft.id, key: prayer.key },
      ({ id }) => withoutName("update", { ...body, id }),
      ({ id }) => change({ id }),
    )
    clear()
    if (serious) setToldUs(words)
    else onSent()
  }

  if (toldUs !== null) {
    return (
      <Sheet open onClose={() => onSent({ quietly: true })} title="Thank you for telling us">
        <GetHelp words={toldUs}>
          <p>Our leaders will read it and pray for you. But they can&apos;t see who you are, so they can&apos;t come to you.</p>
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
      />
    </Sheet>
  )
}
