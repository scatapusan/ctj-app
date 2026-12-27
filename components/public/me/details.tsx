import { topicsFor, type TopicField, type TopicKey } from "@/components/public/me/topics"
import { Button } from "@/components/ui/button"
import type { MyCircle } from "@/lib/api-types"
import { ageOn, longDay } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
import { isGuestEmail } from "@/lib/new-person"
import type { Member } from "@/lib/types"
import { cn } from "@/lib/utils"

function shown(member: Member, field: TopicField): string {
  const value = member[field.key]?.trim() ?? ""
  if (!value) return ""
  if (field.kind === "birthday") return longDay(value)
  if (field.kind === "mobile") return formatMobile(value)
  return value
}

/** Everything they've told us, a card per topic. What isn't there is offered in one line, not a column of dashes. */
export function Details({
  member,
  circle,
  today,
  onEdit,
}: {
  member: Member
  circle: MyCircle | null
  today: string
  onEdit: (topic: TopicKey) => void
}) {
  const age = ageOn(member.birthdate, today)
  const needsGuardian = age !== null && age < 18 && !member.emergency_contact_number
  return (
    <div className="space-y-3">
      {topicsFor(circle).map((topic) => {
        const rows = topic.fields.map((field) => ({ ...field, value: shown(member, field) }))
        // The email can't be changed here, so it isn't one of the fields.
        // Someone who never gave one is filed under an address we made up.
        const showsEmail = topic.key === "contact" && !isGuestEmail(member.email)
        const filled = [...(showsEmail ? [{ key: "email", label: "Email", value: member.email, wide: true }] : []), ...rows].filter(
          (row) => row.value,
        )
        const missing = rows.filter((row) => !row.value).map((row) => row.label)
        const ask = topic.key === "emergency" && needsGuardian
        return (
          <section
            key={topic.key}
            aria-labelledby={`topic-${topic.key}`}
            className={cn("rounded-2xl border-2 border-foreground px-4 pb-4 pt-3", filled.length > 0 ? "bg-card" : "border-dashed", ask && "bg-secondary")}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h3 id={`topic-${topic.key}`} className="title-md">
                {topic.title}
              </h3>
              <Button
                id={`open-${topic.key}`}
                variant="outline"
                size="sm"
                aria-label={`${filled.length > 0 ? "Edit" : "Add"}: ${topic.title}`}
                onClick={() => onEdit(topic.key)}
              >
                {filled.length > 0 ? "Edit" : "Add"}
              </Button>
            </div>
            {ask && (
              <p className="mt-1 text-[0.9375rem] font-bold">
                We don&apos;t have your parent or guardian&apos;s number yet. Please add it, so we know who to call if something happens.
              </p>
            )}
            {filled.length > 0 && (
              <dl className="mt-2 grid grid-cols-two gap-x-4 gap-y-3">
                {filled.map((row) => (
                  <div key={row.key} className={cn("min-w-0", row.wide && "col-span-2")}>
                    <dt className="text-sm font-semibold text-muted-foreground">{row.label}</dt>
                    <dd className="whitespace-pre-line break-words font-bold leading-snug">{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {rows.some((row) => row.toConnect && row.value) && (
              <p className="mt-3 text-sm">A leader will connect you. Then they&apos;ll show up at the top of this page.</p>
            )}
            {missing.length > 0 && !ask && (
              <p className={cn("text-sm text-muted-foreground", filled.length > 0 && "mt-3")}>
                {filled.length > 0 ? `You can still add: ${missing.join(", ")}` : topic.whenEmpty}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}
