import Link from "next/link"
import { whoHasIt } from "@/components/admin/follow-up/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, Chevron } from "@/components/admin/person-line"
import { Sheet } from "@/components/ui/sheet"
import type { CarePerson, FollowUpAction } from "@/lib/api-types"
import { ME } from "@/lib/follow-ups"

const ACTIONS: { action: FollowUpAction; label: string; hint?: string }[] = [
  { action: "claimed", label: "I'll say hello" },
  { action: "replied", label: "They replied" },
  { action: "coming", label: "They're coming" },
  { action: "wrong_number", label: "Wrong number" },
  { action: "not_now", label: "Not now", hint: "Off the list until they come again" },
  { action: "moved", label: "Moved away", hint: "Off the list until they come again" },
]

const big = "flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-edge bg-secondary px-4 py-2.5 text-left text-lg font-extrabold hover:bg-primary hover:text-primary-foreground"
const row = "flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left font-extrabold hover:bg-muted"

/** Everything else a leader might have to say about one person. All of it is a tap. */
export function MoreSheet({
  person,
  today,
  remembers,
  onMessage,
  onDisciple,
  onLifeline,
  onRecord,
  onClose,
}: {
  /** Null keeps it closed. */
  person: CarePerson | null
  today: string
  /** The database can save taps. */
  remembers: boolean
  /** Only when the card itself doesn't offer it. */
  onMessage?: () => void
  /** Someone to walk with, when they have nobody yet. It's what a hello is for. */
  onDisciple?: () => void
  onLifeline?: () => void
  onRecord: (action: FollowUpAction) => void
  onClose: () => void
}) {
  const { latest } = person ?? {}
  const actions = remembers ? ACTIONS.filter(({ action }) => !(latest?.by === ME && latest.action === action)) : []
  return (
    <Sheet
      open={person !== null}
      onClose={onClose}
      title={person ? callName(person) : ""}
      description={latest ? whoHasIt(latest, today) : undefined}
      size="sm"
    >
      {(onDisciple || onLifeline) && (
        <div className="mb-3 space-y-2.5">
          {onDisciple && (
            <button type="button" className={big} onClick={onDisciple}>
              I&apos;ll disciple them
            </button>
          )}
          {onLifeline && (
            <button type="button" className={big} onClick={onLifeline} aria-haspopup="dialog">
              Add to a Lifeline
              <Chevron />
            </button>
          )}
        </div>
      )}
      <ul className="-mx-3">
        {onMessage && (
          <li>
            <button type="button" className={row} onClick={onMessage}>
              Message
            </button>
          </li>
        )}
        {actions.map(({ action, label, hint }) => (
          <li key={action}>
            <button
              type="button"
              className={row}
              onClick={() => {
                onRecord(action)
                onClose()
              }}
            >
              <span>
                {label}
                {hint && <span className="block text-sm font-medium text-muted-foreground">{hint}</span>}
              </span>
            </button>
          </li>
        ))}
        <li className="mt-1 border-t-2 border-edge pt-1">
          <Link href={personHref(person?.memberId ?? "", "follow-ups")} className={row}>
            Open their page
            <Chevron />
          </Link>
        </li>
      </ul>
    </Sheet>
  )
}
