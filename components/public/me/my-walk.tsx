"use client"

import { useEffect, useRef, useState } from "react"
import { FindMe, type FoundPerson } from "@/components/public/find-me"
import { AskPin } from "@/components/public/me/ask-pin"
import { ChangePin } from "@/components/public/me/change-pin"
import { EditTopic, type Typing } from "@/components/public/me/edit-topic"
import { MyPage } from "@/components/public/me/my-page"
import type { Profile } from "@/components/public/me/profile"
import { TOPICS, type TopicKey } from "@/components/public/me/topics"
import { useAutoLock } from "@/components/public/me/use-auto-lock"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { toast } from "@/lib/toast"
import { useSteps } from "@/lib/use-steps"

type MeStep =
  | { at: "who" }
  /** `mobile` is what they've just found themselves with, so the PIN step needn't ask for it again. */
  | { at: "pin"; person: FoundPerson; mobile?: string; lockedItself?: boolean }
  /** A sheet is a step too, so the phone's Back button closes it instead of leaving. */
  | { at: "page"; person: FoundPerson; sheet?: TopicKey | "change-pin"; typed?: Typing }

/**
 * A member's own page. The PIN and everything it opened are kept in this
 * component's memory and nowhere else, so locking is simply forgetting.
 *
 * What they were typing is the exception. People go to Messenger to ask their
 * mother for a number, and shouldn't come back to an empty box. It's put back
 * after their PIN, and gone as soon as somebody else is looked up.
 */
export function MyWalk({ today }: { today: string }) {
  const { step, go, back, finish } = useSteps<MeStep>({ at: "who" })
  const [opened, setOpened] = useState<{ pin: string; profile: Profile } | null>(null)
  const unsaved = useRef<{ memberId: string; topic: TopicKey; typed: Typing } | null>(null)

  // Back to the button that opened the sheet. Phones don't focus a button when
  // it's tapped, so the sheet itself can't tell where it was opened from.
  const sheet = step.at === "page" ? step.sheet : undefined
  const lastSheet = useRef(sheet)
  useEffect(() => {
    if (!sheet && lastSheet.current) document.getElementById(`open-${lastSheet.current}`)?.focus({ preventScroll: true })
    // Closed or saved, not locked.
    if (!sheet && step.at === "page") unsaved.current = null
    lastSheet.current = sheet
  }, [sheet, step.at])

  /** Unless they closed it themselves while it was saving: going back again would leave the page. */
  function closeSheet(saved: typeof sheet) {
    if (lastSheet.current === saved) back()
  }

  function lock(next: MeStep) {
    setOpened(null)
    finish(next)
  }
  useAutoLock(opened !== null, () => step.at === "page" && lock({ at: "pin", person: step.person, lockedItself: true }))

  if (step.at === "page" && opened) {
    const { pin, profile } = opened
    const { person } = step
    const topic = TOPICS.find((one) => one.key === sheet)
    return (
      <PublicShell
        wide
        action={
          <Button variant="outline" size="sm" onClick={() => lock({ at: "who" })}>
            Lock
          </Button>
        }
      >
        <MyPage
          profile={profile}
          today={today}
          onEdit={(key) => go({ at: "page", person, sheet: key })}
          onChangePin={() => go({ at: "page", person, sheet: "change-pin" })}
        />
        {topic && (
          <EditTopic
            key={topic.key}
            topic={topic}
            member={profile.member}
            pin={pin}
            typedBefore={step.typed}
            onTyping={(typed) => {
              unsaved.current = { memberId: person.id, topic: topic.key, typed }
            }}
            onClose={back}
            onPin={(newPin, fresh) => setOpened({ pin: newPin, profile: fresh })}
            onSaved={(member) => {
              setOpened((now) => now && { ...now, profile: { ...now.profile, member } })
              closeSheet(topic.key)
              toast.success("Saved")
            }}
          />
        )}
        {sheet === "change-pin" && (
          <ChangePin
            memberId={profile.member.id}
            onClose={back}
            onChanged={(newPin) => {
              setOpened((now) => now && { ...now, pin: newPin })
              closeSheet("change-pin")
              toast.success("Your PIN is changed")
            }}
          />
        )}
      </PublicShell>
    )
  }

  if (step.at !== "who") {
    const { person } = step
    return (
      <PublicShell back={<BackButton onClick={() => finish({ at: "who" })} />} action={null}>
        <Step
          key={person.id}
          title={`Hi, ${person.firstName}!`}
          intro={step.at === "pin" && step.lockedItself ? "We locked your page because nobody had used it for a while." : undefined}
        >
          <AskPin
            memberId={person.id}
            mobile={step.at === "pin" ? step.mobile : undefined}
            onOpen={(pin, profile) => {
              setOpened({ pin, profile })
              const kept = unsaved.current
              finish({ at: "page", person }, kept ? { at: "page", person, sheet: kept.topic, typed: kept.typed } : undefined)
            }}
          />
        </Step>
      </PublicShell>
    )
  }

  return (
    <PublicShell action={null}>
      <Step key="who" title="Let's find you" intro="Then you can see the events you've been to and update your details." announce={false}>
        <FindMe
          onFound={(person, _answers, typed) => {
            if (unsaved.current?.memberId !== person.id) unsaved.current = null
            go({ at: "pin", person, mobile: typed.mobile })
          }}
        />
        <p className="mt-6 text-[15px] text-muted-foreground">
          Not on the list yet? Check in at the next event first, then come back here.
        </p>
      </Step>
    </PublicShell>
  )
}
