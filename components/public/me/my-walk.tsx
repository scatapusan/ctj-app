"use client"

import { useEffect, useRef, useState } from "react"
import { Forget } from "@/components/public/check-in/forget"
import { FindMe } from "@/components/public/find-me"
import { AskPin } from "@/components/public/me/ask-pin"
import { ChangePin } from "@/components/public/me/change-pin"
import { EditTopic, type Typing } from "@/components/public/me/edit-topic"
import { MyPage } from "@/components/public/me/my-page"
import { openProfile, type Profile } from "@/components/public/me/profile"
import { TalkedWhenSheet } from "@/components/public/me/talked-when"
import { topicsFor, type TopicKey } from "@/components/public/me/topics"
import { useAutoLock } from "@/components/public/me/use-auto-lock"
import { groupFor, WeMet, type MeetingDraft, type SentMeeting } from "@/components/public/me/we-met"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import type { KnownPerson, MyCircle, MyDisciple } from "@/lib/api-types"
import { whenWas } from "@/lib/event-texts"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"
import { useSteps } from "@/lib/use-steps"

interface PageStep {
  at: "page"
  person: KnownPerson
  /**
   * A sheet is a step too, so the phone's Back button closes it instead of leaving. "We met" and "We talked" have the
   * id of whom with, and so has putting the last time right.
   */
  sheet?: TopicKey | "change-pin" | `met-${string}` | `talked-${string}` | `last-${string}`
  /** To carry on with. */
  typed?: Typing
  meeting?: MeetingDraft
}

type MeStep =
  | { at: "who" }
  /**
   * `mobile` is what they've just found themselves with, so the PIN step needn't
   * ask for it again. `greeted`: this phone knew them, and nobody looked them up.
   */
  | { at: "pin"; person: KnownPerson; mobile?: string; lockedItself?: boolean; greeted?: boolean }
  | PageStep

/** On a phone that remembers one person, it begins at their PIN. */
const begin = (known: KnownPerson[]): MeStep => (known.length === 1 ? { at: "pin", person: known[0], greeted: true } : { at: "who" })

/**
 * A member's own page. The PIN and everything it opened are kept in this
 * component's memory and nowhere else, so locking is simply forgetting.
 *
 * What they were typing is the exception. People go to Messenger to ask their
 * mother for a number, and shouldn't come back to an empty box. It's put back
 * after their PIN, and gone as soon as somebody else is looked up.
 */
export function MyWalk({
  today: whenItLoaded,
  remembered = [],
}: {
  today: string
  /** Whom this phone knows. */
  remembered?: KnownPerson[]
}) {
  const [known, setKnown] = useState(remembered)
  const { step, go, back, finish } = useSteps<MeStep>(begin(remembered))
  const [opened, setOpened] = useState<{ pin: string; profile: Profile } | null>(null)
  /** The sheet they were in, with what they'd typed. */
  const unsaved = useRef<PageStep | null>(null)

  // Back to the button that opens the sheet. The sheet only knows what was tapped,
  // and nothing was when it came up again after the page had locked.
  const sheet = step.at === "page" ? step.sheet : undefined
  const lastSheet = useRef(sheet)
  useEffect(() => {
    if (!sheet && lastSheet.current) {
      // Once today is on file, "We met" has become "Change who was there", and the other way around.
      const whom = lastSheet.current.replace(/^(met|last)-/, "")
      const opener = [lastSheet.current, `last-${whom}`, `met-${whom}`].map((one) => document.getElementById(`open-${one}`)).find(Boolean)
      opener?.focus({ preventScroll: true })
    }
    // Closed or saved, not locked.
    if (!sheet && step.at === "page") unsaved.current = null
    lastSheet.current = sheet
  }, [sheet, step.at])

  const current = useRef(step)
  useEffect(() => {
    current.current = step
  })
  /** Unless they closed it themselves while it was saving: going back again would leave the page. */
  function closeSheet(saved: PageStep) {
    if (current.current === saved) back()
  }

  /** What was just saved goes on the page of whoever saved it. By now that can be locked, or somebody else's open. */
  function update(memberId: string, patch: Partial<Profile>) {
    setOpened((now) => (now?.profile.member.id === memberId ? { ...now, profile: { ...now.profile, ...patch } } : now))
  }

  /** The PIN it's open with now. That can be another one than when they saved: changed on another phone, and typed since. */
  const pinNow = useRef("")
  useEffect(() => {
    pinNow.current = opened?.pin ?? ""
  }, [opened])
  /** Undo: a meeting is on file as it was before, or not at all. */
  async function takeBack(memberId: string, id: string, before: SentMeeting | null) {
    const pin = pinNow.current
    try {
      const { circle } = await api<{ circle: MyCircle }>("/api/attend/met", { method: before ? "POST" : "DELETE", body: { memberId, pin, id, ...before } })
      update(memberId, { circle })
      toast.success("Undone")
    } catch (failure) {
      toast.error("Couldn't undo that", {
        description: messageOf(failure),
        action: { label: "Try again", onClick: () => void takeBack(memberId, id, before) },
      })
    }
  }
  /** It never happened. */
  async function remove(memberId: string, meeting: SentMeeting) {
    try {
      const { circle } = await api<{ circle: MyCircle }>("/api/attend/met", { method: "DELETE", body: { memberId, pin: pinNow.current, id: meeting.id } })
      update(memberId, { circle })
      toast.success("Meeting removed", { action: { label: "Undo", onClick: () => void takeBack(memberId, meeting.id, meeting) } })
    } catch (failure) {
      toast.error("It's still on file", { description: messageOf(failure), action: { label: "Try again", onClick: () => void remove(memberId, meeting) } })
    }
  }

  /** "We talked", on the day they say. It comes with a way back. */
  async function talked(memberId: string, disciple: MyDisciple, day: string, today: string) {
    const about = { memberId, id: newId() }
    const send = async (method: "POST" | "DELETE") => {
      const { circle } = await api<{ circle: MyCircle }>("/api/attend/talked", {
        method,
        body: { ...about, pin: pinNow.current, personId: disciple.memberId, day },
      })
      update(memberId, { circle })
    }
    const attempt = async (method: "POST" | "DELETE") => {
      try {
        await send(method)
        if (method === "DELETE") toast.success("Undone")
        // Once it has locked, an Undo would have no PIN to go with.
        else toast.success(`You talked with ${disciple.name} ${whenWas(day, today)}`, pinNow.current ? { action: { label: "Undo", onClick: () => void attempt("DELETE") } } : undefined)
      } catch (failure) {
        toast.error(method === "POST" ? "Not saved" : "Couldn't undo that", {
          description: messageOf(failure),
          action: { label: "Try again", onClick: () => void attempt(method) },
        })
      }
    }
    await attempt("POST")
  }

  function lock(next: MeStep) {
    // An Undo that's still up would hold on to the PIN.
    toast.dismiss()
    setOpened(null)
    finish(next)
  }
  useAutoLock(opened !== null, () => step.at === "page" && lock({ at: "pin", person: step.person, lockedItself: true }))

  if (step.at === "page" && opened) {
    const { pin, profile } = opened
    const { person } = step
    const { member, circle } = profile
    // A tab can stay open for days. Every PIN brings the day it is.
    const today = profile.today ?? whenItLoaded
    const topic = topicsFor(circle).find((one) => one.key === sheet)
    const [, about, whom] = sheet?.match(/^(met|last)-(.+)$/) ?? []
    const metWith = circle && whom ? groupFor(circle, whom, member.id, today) : null
    const talkedWith = circle?.disciples.find((one) => sheet === `talked-${one.memberId}`)

    return (
      <PublicShell
        tab="me"
        wide
        action={
          <Button variant="outline" size="sm" onClick={() => lock(begin(known))}>
            Lock
          </Button>
        }
      >
        <MyPage
          profile={profile}
          today={today}
          onReloadCircle={async () => {
            const { today, circle, circleFailed } = await openProfile(member.id, pin)
            update(member.id, { today, circle, circleFailed })
          }}
          onEdit={(key) => go({ at: "page", person, sheet: key })}
          onMet={(id) => go({ at: "page", person, sheet: `met-${id}` })}
          onTalked={(id) => go({ at: "page", person, sheet: `talked-${id}` })}
          onChangeLast={(id) => go({ at: "page", person, sheet: `last-${id}` })}
          onChangePin={() => go({ at: "page", person, sheet: "change-pin" })}
          remembered={known.some((one) => one.id === member.id)}
          onRemembered={() => setKnown([person, ...known])}
          onForgotten={() => setKnown(known.filter((one) => one.id !== member.id))}
        />
        {topic && (
          <EditTopic
            key={topic.key}
            topic={topic}
            member={member}
            pin={pin}
            typedBefore={step.typed}
            onTyping={(typed) => {
              unsaved.current = { ...step, typed }
            }}
            onClose={back}
            onPin={(newPin, fresh) => setOpened({ pin: newPin, profile: fresh })}
            onSaved={(saved) => {
              update(saved.id, { member: saved })
              closeSheet(step)
              toast.success("Saved")
            }}
          />
        )}
        {metWith && (
          <WeMet
            key={sheet}
            group={metWith}
            changing={about === "last"}
            memberId={member.id}
            pin={pin}
            today={today}
            draftBefore={step.meeting}
            onDraft={(meeting) => {
              unsaved.current = { ...step, meeting }
            }}
            onClose={back}
            onPin={(newPin, fresh) => setOpened({ pin: newPin, profile: fresh })}
            onSaved={(id, saved, before) => {
              update(member.id, { circle: saved })
              closeSheet(step)
              const locked = current.current.at !== "page"
              toast.success("Saved", locked ? undefined : { action: { label: "Undo", onClick: () => void takeBack(member.id, id, before) } })
            }}
            onRemove={(meeting) => {
              closeSheet(step)
              void remove(member.id, meeting)
            }}
          />
        )}
        {talkedWith && (
          <TalkedWhenSheet
            name={talkedWith.name}
            today={today}
            onClose={back}
            onDay={(day) => {
              closeSheet(step)
              void talked(member.id, talkedWith, day, today)
            }}
          />
        )}
        {sheet === "change-pin" && (
          <ChangePin
            memberId={member.id}
            onClose={back}
            onChanged={(newPin) => {
              setOpened((now) => now && { ...now, pin: newPin })
              closeSheet(step)
              toast.success("Your PIN is changed")
            }}
          />
        )}
      </PublicShell>
    )
  }

  function choose(person: KnownPerson, mobile?: string) {
    if (unsaved.current?.person.id !== person.id) unsaved.current = null
    go({ at: "pin", person, mobile })
  }
  const forget = (people: KnownPerson[]) => (
    <Forget
      ids={people.map((person) => person.id)}
      onForgotten={() => {
        setKnown([])
        finish({ at: "who" })
        toast.success("This phone has forgotten you")
      }}
    />
  )

  if (step.at !== "who") {
    const { person } = step
    const { mobile, lockedItself, greeted } = step.at === "pin" ? step : {}
    return (
      <PublicShell tab={greeted ? "me" : undefined} back={greeted ? undefined : <BackButton onClick={() => finish({ at: "who" })} />} action={null}>
        <Step
          key={person.id}
          title={`Hi, ${person.firstName}!`}
          intro={lockedItself ? "We locked your page because nobody had used it for a while." : undefined}
          announce={!greeted}
        >
          <AskPin
            memberId={person.id}
            mobile={mobile}
            onOpen={(pin, profile) => {
              setOpened({ pin, profile })
              finish({ at: "page", person }, unsaved.current ?? undefined)
            }}
          />
          {greeted && (
            <div className="mt-6 grid gap-2 border-t-2 border-dashed border-border pt-5">
              <Button variant="outline" size="lg" className="whitespace-normal [overflow-wrap:anywhere]" onClick={() => go({ at: "who" })}>
                I&apos;m not {person.firstName}
              </Button>
              {forget([person])}
            </div>
          )}
        </Step>
      </PublicShell>
    )
  }

  const several = known.length > 1
  return (
    <PublicShell tab="me" action={null}>
      <Step
        key="who"
        title={several ? "Which one is you?" : "Let's find you"}
        intro={several ? undefined : "Then you can see who walks with you, the events you've been to, and your details."}
        announce={false}
      >
        {several && (
          <>
            <ul className="space-y-2.5">
              {known.map((person) => (
                <li key={person.id}>
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full justify-start whitespace-normal text-left [overflow-wrap:anywhere]"
                    onClick={() => choose(person)}
                  >
                    {person.firstName} {person.lastInitial}
                  </Button>
                </li>
              ))}
            </ul>
            {forget(known)}
            <h2 className="title-lg mb-3 mt-7">Someone else?</h2>
          </>
        )}
        <FindMe onFound={(person, _answers, typed) => choose(person, typed.mobile)} />
        <p className="mt-6 text-[15px] text-muted-foreground">
          Not on the list yet? Check in at the next event first, then come back here.
        </p>
      </Step>
    </PublicShell>
  )
}
