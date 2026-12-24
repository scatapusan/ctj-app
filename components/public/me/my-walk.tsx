"use client"

import { useEffect, useRef, useState } from "react"
import { FindMe, type FoundPerson } from "@/components/public/find-me"
import { AskPin } from "@/components/public/me/ask-pin"
import { ChangePin } from "@/components/public/me/change-pin"
import { EditTopic } from "@/components/public/me/edit-topic"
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
  | { at: "pin"; person: FoundPerson; lockedItself?: boolean }
  /** A sheet is a step too, so the phone's Back button closes it instead of leaving. */
  | { at: "page"; person: FoundPerson; sheet?: TopicKey | "change-pin" }

/**
 * A member's own page. The PIN and everything it opened are kept in this
 * component's memory and nowhere else, so locking is simply forgetting.
 */
export function MyWalk({ today }: { today: string }) {
  const { step, go, back, finish } = useSteps<MeStep>({ at: "who" })
  const [opened, setOpened] = useState<{ pin: string; profile: Profile } | null>(null)

  // Back to the button that opened the sheet. Phones don't focus a button when
  // it's tapped, so the sheet itself can't tell where it was opened from.
  const sheet = step.at === "page" ? step.sheet : undefined
  const lastSheet = useRef(sheet)
  useEffect(() => {
    if (!sheet && lastSheet.current) document.getElementById(`open-${lastSheet.current}`)?.focus({ preventScroll: true })
    lastSheet.current = sheet
  }, [sheet])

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
            onClose={back}
            onPin={(newPin, fresh) => setOpened({ pin: newPin, profile: fresh })}
            onSaved={(member) => {
              setOpened((now) => now && { ...now, profile: { ...now.profile, member } })
              closeSheet(topic.key)
              toast.success("Na-save na")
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
              toast.success("Napalitan na ang PIN mo")
            }}
          />
        )}
      </PublicShell>
    )
  }

  if (step.at !== "who") {
    const { person } = step
    return (
      <PublicShell back={<BackButton label="Bumalik" onClick={() => finish({ at: "who" })} />} action={null}>
        <Step
          key={person.id}
          title={`Hi, ${person.firstName}!`}
          intro={step.at === "pin" && step.lockedItself ? "Ni-lock muna namin ang page mo, kasi matagal nang walang gumagamit." : undefined}
        >
          <AskPin
            memberId={person.id}
            onOpen={(pin, profile) => {
              setOpened({ pin, profile })
              finish({ at: "page", person })
            }}
          />
        </Step>
      </PublicShell>
    )
  }

  return (
    <PublicShell action={null}>
      <Step key="who" title="Sino ka?" intro="Para makita mo ang mga event na napuntahan mo, at ma-update ang details mo." announce={false}>
        <FindMe onFound={(person) => go({ at: "pin", person })} />
        <p className="mt-6 text-[15px] text-muted-foreground">
          Wala ka pa sa list? Mag-check in ka muna sa susunod na event, tapos balik ka dito.
        </p>
      </Step>
    </PublicShell>
  )
}
