"use client"

import { useState } from "react"
import { numberFor, withoutName } from "@/components/public/pray/on-this-phone"
import { WordsForm } from "@/components/public/pray/words-form"
import { Sheet } from "@/components/ui/sheet"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { PrayerKey } from "@/lib/prayer-types"
import { useDraft } from "@/lib/use-draft"

/** What there is to say, so that whoever is shy only has to send it. */
const THANK_YOU = "Thank you for praying!"

/** News about a prayer that was written here, or that God answered it. */
export function UpdateSheet({ prayer, answered, onClose, onSent }: { prayer: PrayerKey; answered: boolean; onClose: () => void; onSent: () => void }) {
  const [blank] = useState(() => ({ id: newId(), words: answered ? THANK_YOU : "" }))
  const { value: draft, change, clear } = useDraft(`ctj-pray-${answered ? "answer" : "update"}-${prayer.id}`, blank)

  async function send(words: string) {
    const body = { id: draft.id, prayerId: prayer.id, key: prayer.key, phone: numberFor(manilaDay()), words, answered }
    await withoutName("/api/prayers/updates", { method: "POST", body })
    clear()
    onSent()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={answered ? "God answered!" : "Add an update"}
      description={answered ? "Tell everyone who prayed, so they can thank God with you. A leader reads it first." : "People who prayed would love to know. A leader reads it first."}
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
