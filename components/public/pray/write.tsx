"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { GetHelp } from "@/components/public/pray/get-help"
import { HelpRow } from "@/components/public/pray/help-row"
import { sendPrayer } from "@/components/public/pray/on-this-phone"
import { sizeOf } from "@/components/public/pray/prayer-card"
import { NOTHING_CHOSEN, SeriousChoices, WhatLeadersCanDo, type SeriousChoice } from "@/components/public/pray/serious-choices"
import { startWriting, writeHref } from "@/components/public/pray/use-writing"
import { isHelping, WordsForm } from "@/components/public/pray/words-form"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { ChoiceGroup } from "@/components/ui/choice"
import { newId } from "@/lib/new-id"
import type { Audience, PrayerKind } from "@/lib/prayer-types"
import { saysHowToReachThem } from "@/lib/prayer-words"
import { soundsSerious } from "@/lib/sounds-serious"
import { toast } from "@/lib/toast"
import { dropDraft, keepDraft, useDraft } from "@/lib/use-draft"
import { cn } from "@/lib/utils"

const ASKS: Record<PrayerKind, { title: string; example: string }> = {
  ask: { title: "What can we pray for?", example: "My mama's operation is on Monday. Please pray that it goes well." },
  thanks: { title: "What do you want to thank God for?", example: "I passed all my exams. Thank You, Lord!" },
}

interface Draft extends SeriousChoice {
  /** Made with the form, so a second try after a lost reply is the same prayer. */
  id: string
  key: string
  words: string
  audience: Audience
  remembered: boolean
}

const draftOf = (kind: PrayerKind) => `ctj-pray-${kind}`

/** For whoever comes in by the wall. They may not be the one who was writing. */
export const forgetDrafts = () => (["ask", "thanks"] as const).forEach((kind) => dropDraft(draftOf(kind)))

/**
 * Leaving takes the words along: the next one who opens this may be a sister, or
 * whoever it's about. Only a page that the phone threw away still has them.
 */
function useLeavesNothing(kind: PrayerKind, draft: Draft, clear: () => void) {
  const router = useRouter()
  const typed = useRef(draft)
  useEffect(() => {
    typed.current = draft
  }, [draft])
  useEffect(
    () => () => {
      const left = typed.current
      clear()
      // Nor does it say that there was something serious.
      if (!left.words.trim() || soundsSerious(left.words)) return
      toast.info("What you wrote isn't kept here", {
        action: {
          label: "Bring it back",
          onClick: () => {
            keepDraft(draftOf(kind), left)
            if (window.location.pathname === "/pray") startWriting(kind)
            else router.push(writeHref(kind))
          },
        },
      })
    },
    [kind, clear, router],
  )
}

/** Something to pray for, or to thank God for. No name, no sign-in. */
export function Write({ kind, onClose, onPray }: { kind: PrayerKind; onClose: () => void; /** To pray for what others wrote. Null when there's nothing. */ onPray: (() => void) | null }) {
  const [blank] = useState<Draft>(() => ({ id: newId(), key: newId(), words: "", audience: "everyone", remembered: true, ...NOTHING_CHOSEN }))
  const { value: draft, change, clear } = useDraft(draftOf(kind), blank)
  const [sent, setSent] = useState<{ words: string; serious: boolean; audience: Audience; remembered: boolean } | null>(null)
  useLeavesNothing(kind, sent ? blank : draft, clear)

  async function send(words: string, serious: boolean) {
    const audience = serious && !draft.everyoneAnyway ? "leaders" : draft.audience
    const remembered = serious ? draft.rememberedAnyway : draft.remembered
    await sendPrayer(draft, { kind, words, audience, remembered }, change)
    clear()
    setSent({ words, serious, audience, remembered })
  }

  return (
    // From the help it's back to what they wrote, and from there to the wall.
    <PublicShell back={<BackButton onClick={() => (isHelping() ? window.history.back() : onClose())} />} action={null}>
      {sent ? (
        <Sent {...sent} kind={kind} onClose={onClose} onPray={onPray} />
      ) : (
        <WordsForm
          title={
            <div>
              <h1 className="title-xl">{ASKS[kind].title}</h1>
              <p className="mt-2 text-[1.0625rem] font-semibold">Nobody can see who wrote it, not even the leaders.</p>
            </div>
          }
          label={ASKS[kind].title}
          placeholder={ASKS[kind].example}
          words={draft.words}
          onWords={(words) => change({ words })}
          onSend={send}
          after={kind === "ask" && <HelpRow />}
          beforeSerious={
            <SeriousChoices value={draft} onChange={change} wall={draft.audience === "everyone" ? "prayer" : null} />
          }
          seriousOnWall={draft.audience === "everyone" && draft.everyoneAnyway}
          onlyLeaders={draft.audience === "leaders"}
        >
          <ChoiceGroup
            legend="Who can see it?"
            value={draft.audience}
            onChange={(audience) => change({ audience })}
            options={[
              { value: "everyone", label: "Everyone", hint: "On the wall, once a leader has read it. Anyone can open the wall, even people who know you." },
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
  kind,
  words,
  serious,
  audience,
  remembered,
  onClose,
  onPray,
}: {
  kind: PrayerKind
  words: string
  serious: boolean
  audience: Audience
  remembered: boolean
  onClose: () => void
  onPray: (() => void) | null
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const top = () => window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
    top()
    // The step with the numbers is taken back after this (words-form.tsx), and then the browser goes to where the form was.
    const again = () => requestAnimationFrame(() => requestAnimationFrame(top))
    window.addEventListener("popstate", again, { once: true })
    return () => window.removeEventListener("popstate", again)
  }, [])
  return (
    <div className="space-y-5">
      <div>
        <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
          {serious ? "Thank you for telling us." : "Thank you. It's sent."}
        </h1>
        {!serious && (
          <p className="mt-2 text-[1.0625rem] leading-relaxed">
            {audience === "leaders" ? `Our leaders will read it and pray. Nobody else will see it.${saysHowToReachThem(words) ? " You left a way to reach you, so one of them can." : ""}` : "A leader reads it first. Then it goes on the wall, where people can pray for it."}
            {remembered && " Come back any time to see how it's going. It's under “Yours”."}
          </p>
        )}
      </div>
      {serious ? (
        <GetHelp words={words}>
          <WhatLeadersCanDo reachable={audience === "leaders" && saysHowToReachThem(words)} />
          <p>{remembered ? "It's on this phone, under “Yours”. You can take it down there." : "It isn't kept on this phone."}</p>
        </GetHelp>
      ) : (
        // Dashed, because it isn't there yet.
        <p className={cn("pop-in whitespace-pre-line break-words rounded-2xl border-2 border-dashed border-edge px-4 py-4", sizeOf(words))}>{words}</p>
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
      {kind === "ask" && !serious && <HelpRow />}
    </div>
  )
}
