"use client"

import { useState } from "react"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { EditSheet } from "@/components/admin/people/edit-sheet"
import { fieldsIn, type MemberPatch } from "@/components/admin/people/fields"
import { whatHappened } from "@/components/admin/people/follow-up-words"
import { useSay } from "@/components/admin/talking"
import { Button } from "@/components/ui/button"
import type { PersonDetail } from "@/lib/api-types"
import { momentLabel } from "@/lib/manila"
import { dialable, formatMobile } from "@/lib/mobile"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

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
}: {
  id: string
  detail: PersonDetail
  onChange: (patch: MemberPatch) => void
}) {
  const say = useSay()
  const { member, minor, age, kind, followUps, signUpGuardian } = detail
  const name = member.nickname || member.first_name
  const [messaging, setMessaging] = useState(false)
  const [adding, setAdding] = useState<"emergency" | "contact" | "about" | null>(null)

  const about = kind === "first-timer" ? "welcome" : "missed"
  // A parent may have left their number on a retreat sign-up and nowhere else.
  const fromSignUp = member.emergency_contact_number ? null : signUpGuardian
  const guardian = fromSignUp ?? { name: member.emergency_contact_name, number: member.emergency_contact_number }

  const canMessage = minor ? Boolean(guardian.number) : true

  return (
    <section aria-labelledby="reach-out" className="panel p-4 sm:p-5">
      <h2 id="reach-out" className="title-lg">
        Reach out
      </h2>

      {minor && (
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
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
            onClick={() => setMessaging(true)}
          >
            {minor ? "Message parent or guardian" : <span className="min-w-0 break-words">Message {name}</span>}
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
          <h3 className="text-[0.9375rem] font-extrabold">Who has reached out</h3>
          <ul className="mt-1.5 space-y-1.5">
            {followUps.slice(0, 10).map((entry) => (
              <li key={`${entry.at}-${entry.action}`} className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.9375rem]">
                <span className="font-semibold">{whatHappened(entry)}</span>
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
        // So the next leader sees that someone has.
        onReached={(how) => void say({ memberId: id, firstName: member.first_name, nickname: member.nickname ?? null, minor }, how)}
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
      <p className="text-[0.9375rem] font-semibold">{children}</p>
      <Button variant="outline" size="sm" className="mt-2.5" onClick={onAction}>
        {action}
      </Button>
    </div>
  )
}
