"use client"

import { useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { EditSheet } from "@/components/admin/people/edit-sheet"
import { fieldsIn, type MemberPatch } from "@/components/admin/people/fields"
import { Button } from "@/components/ui/button"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { FollowUpAction, PersonDetail } from "@/lib/api-types"
import { momentLabel } from "@/lib/manila"
import { dialable, formatMobile } from "@/lib/mobile"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

/** What each saved tap reads like, with the leader who made it. */
const DID: Record<FollowUpAction, (by: string) => string> = {
  claimed: (by) => `${by} said they'll reach out`,
  messaged: (by) => `${by} sent a message`,
  replied: (by) => `They replied to ${by}`,
  coming: (by) => `They told ${by} they're coming`,
  not_now: (by) => `${by} marked them "not now"`,
  moved: (by) => `${by} noted that they moved`,
  wrong_number: (by) => `${by} found the number is wrong`,
}

/**
 * How to reach someone, and who already has.
 *
 * Under 18, or with no birthday on file, that is a parent or guardian. The
 * young person's own number is there for an emergency, without a message button.
 */
export function ReachOut({
  id,
  detail,
  onChange,
  setDetail,
}: {
  id: string
  detail: PersonDetail
  onChange: (patch: MemberPatch) => void
  setDetail: React.Dispatch<React.SetStateAction<PersonDetail | null>>
}) {
  const { call } = useConsole()
  const { member, minor, age, kind, followUps, signUpGuardian } = detail
  const name = member.nickname || member.first_name
  const [messaging, setMessaging] = useState(false)
  const [adding, setAdding] = useState<"emergency" | "contact" | "about" | null>(null)
  const noted = useRef(false)

  const about = kind === "first-timer" ? "welcome" : "missed"
  // A parent may have left their number on a retreat sign-up and nowhere else.
  const fromSignUp = member.emergency_contact_number ? null : signUpGuardian
  const guardian = fromSignUp ?? { name: member.emergency_contact_name, number: member.emergency_contact_number }

  const canMessage = minor ? Boolean(guardian.number) : true

  /** So the next leader sees that someone has. One note per time the sheet opens. */
  async function noteMessage() {
    if (noted.current) return
    noted.current = true
    try {
      const { latest } = await call<{ latest: PersonDetail["followUps"][number] }>("/api/admin/follow-ups", {
        method: "POST",
        body: { memberId: id, action: "messaged" },
      })
      setDetail((now) => now && { ...now, followUps: [latest, ...now.followUps] })
    } catch (failure) {
      // 409: this server doesn't keep follow-ups yet, so there's nothing to tell anyone.
      if (failure instanceof ApiFailure && failure.status === 409) return
      noted.current = false
      toast.error("Couldn't note that you messaged them", { description: messageOf(failure) })
    }
  }

  return (
    <section aria-labelledby="reach-out" className="panel p-4 sm:p-5">
      <h2 id="reach-out" className="title-lg">
        Reach out
      </h2>

      {minor && (
        <p className="mt-1 text-[15px] text-muted-foreground">
          {age === null
            ? `There's no birthday on file, so we treat ${name} as under 18. Messages go to a parent or guardian.`
            : `${name} is under 18, so messages go to a parent or guardian.`}
        </p>
      )}

      <div className="mt-4 space-y-4">
        {minor ? (
          guardian.number ? (
            <NumberLine
              label={guardian.name ? "Parent or guardian" : "Parent or guardian, no name saved"}
              who={guardian.name}
              number={guardian.number}
              note={fromSignUp ? "From a retreat sign-up" : undefined}
            />
          ) : (
            <Missing action="Add one" onAction={() => setAdding("emergency")}>
              {guardian.name ? `${guardian.name} is on file, but with no number.` : "No parent or guardian on file."} Ask {name} in person,
              with another leader, who we can contact.
            </Missing>
          )
        ) : member.contact_number ? (
          <NumberLine label="Their number" number={member.contact_number} />
        ) : (
          <Missing action="Add one" onAction={() => setAdding("contact")}>
            No number on file.
          </Missing>
        )}

        {canMessage && (
          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              noted.current = false
              setMessaging(true)
            }}
          >
            {minor ? "Message parent or guardian" : <span className="truncate">Message {name}</span>}
          </Button>
        )}

        {minor && member.contact_number && (
          <div className="border-t-2 border-muted pt-4">
            <NumberLine label="Their own number, for emergencies" number={member.contact_number} />
          </div>
        )}
        {age === null && (
          <div className="border-t-2 border-muted pt-3">
            <Button variant="link" size="sm" className="px-0" onClick={() => setAdding("about")}>
              Add their birthday
            </Button>
          </div>
        )}
      </div>

      {followUps.length > 0 && (
        <div className="mt-4 border-t-2 border-muted pt-4">
          <h3 className="text-[15px] font-extrabold">Who has reached out</h3>
          <ul className="mt-1.5 space-y-1.5">
            {followUps.map((entry) => (
              <li key={`${entry.at}-${entry.action}`} className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
                <span className="font-semibold">{DID[entry.action](entry.by)}</span>
                <span className="text-sm tabular-nums text-muted-foreground">{momentLabel(entry.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ContactSheet
        person={messaging ? { memberId: id, name } : null}
        about={about}
        onClose={() => setMessaging(false)}
        onReached={noteMessage}
      />
      <EditSheet
        id={id}
        detail={detail}
        open={adding !== null}
        title={
          adding === "emergency" ? "Parent or guardian" : adding === "contact" ? "Their number" : "Their birthday"
        }
        fields={
          adding === "emergency"
            ? fieldsIn("emergency")
            : fieldsIn(adding ?? "about").filter(({ key }) => key === "contact_number" || key === "birthdate")
        }
        onClose={() => setAdding(null)}
        onChange={onChange}
      />
    </section>
  )
}

function NumberLine({ label, who, number, note }: { label: string; who?: string | null; number: string; note?: string }) {
  const tel = dialable(number)
  async function copy() {
    if (await copyText(formatMobile(number))) toast.success("Number copied")
    else toast.error("Couldn't copy it", { description: "Press and hold the number to copy it yourself." })
  }
  return (
    <div>
      <p className="text-sm font-bold text-muted-foreground">{label}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-[7.5rem] flex-1">
          {who && <p className="break-words font-extrabold leading-tight">{who}</p>}
          <p className="select-text text-lg font-extrabold tabular-nums leading-snug">{formatMobile(number)}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copy}>
            Copy
          </Button>
          {tel && (
            <Button variant="outline" size="sm" asChild>
              <a href={`tel:${tel}`}>Call</a>
            </Button>
          )}
        </div>
      </div>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  )
}

/** Dashed: something we'd expect to have, and don't yet. */
function Missing({ children, action, onAction }: { children: React.ReactNode; action: string; onAction: () => void }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-foreground px-3.5 py-3">
      <p className="text-[15px] font-semibold">{children}</p>
      <Button variant="outline" size="sm" className="mt-2.5" onClick={onAction}>
        {action}
      </Button>
    </div>
  )
}
