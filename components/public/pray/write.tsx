"use client"

import { useEffect, useRef, useState } from "react"
import { GetHelp } from "@/components/public/pray/get-help"
import { forget, justWritten, numberFor, remember, withoutName } from "@/components/public/pray/on-this-phone"
import { sizeOf } from "@/components/public/pray/prayer-card"
import { WordsForm } from "@/components/public/pray/words-form"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { ChoiceGroup } from "@/components/ui/choice"
import { ApiFailure } from "@/lib/api-client"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { Audience, PrayerKind } from "@/lib/prayer-types"
import { useDraft } from "@/lib/use-draft"
import { cn } from "@/lib/utils"

const ASKS: Record<PrayerKind, { title: string; example: string }> = {
  ask: { title: "What can we pray for?", example: "My mama's operation is on Monday. Please pray that it goes well." },
  thanks: { title: "What do you want to thank God for?", example: "I passed all my exams. Thank You, Lord!" },
}

interface Draft {
  /** Made with the form, so a second try after a lost reply is the same prayer. */
  id: string
  key: string
  words: string
  audience: Audience
  remembered: boolean
}

/** Something to pray for, or to thank God for. No name, no sign-in. */
export function Write({ kind, onClose, onPray }: { kind: PrayerKind; onClose: () => void; /** To pray for what others wrote. Null when there's nothing. */ onPray: (() => void) | null }) {
  const [blank] = useState<Draft>(() => ({ id: newId(), key: newId(), words: "", audience: "everyone", remembered: true }))
  const { value: draft, change, clear } = useDraft(`ctj-pray-${kind}`, blank)
  const [sent, setSent] = useState<{ words: string; serious: boolean } | null>(null)

  async function send(words: string, serious: boolean) {
    const { id, key, audience, remembered } = draft
    const written = justWritten({ id, key }, manilaDay())
    // Before we know that it arrived: if the answer gets lost, they can still take it down.
    if (remembered) remember(written)
    else forget(id)
    try {
      await withoutName("/api/prayers", { method: "POST", body: { id, key, phone: numberFor(written.day), kind, words, audience } })
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.status >= 400 && failure.status < 500) forget(id)
      throw failure
    }
    if (remembered) remember({ ...written, arrived: true })
    clear()
    setSent({ words, serious })
  }

  return (
    <PublicShell back={<BackButton onClick={onClose} />} action={null}>
      {sent ? (
        <Sent {...sent} audience={draft.audience} remembered={draft.remembered} onClose={onClose} onPray={onPray} />
      ) : (
        <WordsForm
          title={
            <div>
              <h1 className="title-xl">{ASKS[kind].title}</h1>
              <p className="mt-2 text-[17px] font-semibold">Nobody can see who wrote it, not even the leaders.</p>
            </div>
          }
          label={ASKS[kind].title}
          placeholder={ASKS[kind].example}
          words={draft.words}
          onWords={(words) => change({ words })}
          onSend={send}
        >
          <ChoiceGroup
            legend="Who can see it?"
            value={draft.audience}
            onChange={(audience) => change({ audience })}
            options={[
              { value: "everyone", label: "Everyone", hint: "On the wall, once a leader has read it" },
              { value: "leaders", label: "Only the leaders", hint: kind === "ask" ? "They'll read it and pray for you" : "They'll read it and thank God with you" },
            ]}
          />
          <CheckRow checked={draft.remembered} onCheckedChange={(remembered) => change({ remembered })}>
            <span className="block font-extrabold">Remember it on this phone</span>
            <span className="mt-0.5 block font-medium">
              {draft.remembered
                ? "So you can add an update later, or take it down. Whoever uses this phone can find it under “Yours”."
                : "Nobody will find it on this phone. But you can't add an update or take it down."}
            </span>
          </CheckRow>
        </WordsForm>
      )}
    </PublicShell>
  )
}

function Sent({
  words,
  serious,
  audience,
  remembered,
  onClose,
  onPray,
}: {
  words: string
  serious: boolean
  audience: Audience
  remembered: boolean
  onClose: () => void
  onPray: (() => void) | null
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [])
  return (
    <div className="space-y-5">
      <div>
        <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
          {serious ? "Thank you for telling us." : "Thank you. It's sent."}
        </h1>
        {!serious && (
          <p className="mt-2 text-[17px] leading-relaxed">
            {audience === "leaders" ? "Our leaders will read it and pray. Nobody else will see it." : "A leader reads it first. Then it goes on the wall, where people can pray for it."}
            {remembered && " Come back any time to see how it's going. It's under “Yours”."}
          </p>
        )}
      </div>
      {serious ? (
        <GetHelp>
          <p>Our leaders will read it and pray for you. But they can&apos;t see who you are, so they can&apos;t come to you.</p>
        </GetHelp>
      ) : (
        // Dashed, because it isn't there yet.
        <p className={cn("pop-in whitespace-pre-line break-words rounded-2xl border-2 border-dashed border-foreground px-4 py-4", sizeOf(words))}>{words}</p>
      )}
      <div className="space-y-2.5">
        {onPray && !serious && (
          <Button size="xl" className="w-full" onClick={onPray}>
            Pray for someone too
          </Button>
        )}
        <Button variant="outline" size="lg" className="w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}
