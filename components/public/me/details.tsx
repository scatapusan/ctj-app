import { TOPICS, type TopicField, type TopicKey } from "@/components/public/me/topics"
import { Button } from "@/components/ui/button"
import { ageOn, longDay } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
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
export function Details({ member, today, onEdit }: { member: Member; today: string; onEdit: (topic: TopicKey) => void }) {
  const age = ageOn(member.birthdate, today)
  const needsGuardian = age !== null && age < 18 && !member.emergency_contact_number
  return (
    <div className="space-y-3">
      {TOPICS.map((topic) => {
        const rows = topic.fields.map((field) => ({ ...field, value: shown(member, field) }))
        // The email is on file for everyone but can't be changed here, so it isn't one of the fields.
        const filled = [...(topic.key === "contact" ? [{ key: "email", label: "Email", value: member.email, wide: true }] : []), ...rows].filter(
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
            <div className="flex items-center justify-between gap-3">
              <h3 id={`topic-${topic.key}`} className="title-md">
                {topic.title}
              </h3>
              <Button
                id={`open-${topic.key}`}
                variant="outline"
                size="sm"
                aria-label={`${filled.length > 0 ? "Baguhin" : "Dagdagan"}: ${topic.title}`}
                onClick={() => onEdit(topic.key)}
              >
                {filled.length > 0 ? "Baguhin" : "Dagdagan"}
              </Button>
            </div>
            {ask && (
              <p className="mt-1 text-[15px] font-bold">
                Wala pa kaming number ng parent o guardian mo. Idagdag mo sana, para may matawagan kami kung may mangyari.
              </p>
            )}
            {filled.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3">
                {filled.map((row) => (
                  <div key={row.key} className={cn("min-w-0", row.wide && "col-span-2")}>
                    <dt className="text-sm font-semibold text-muted-foreground">{row.label}</dt>
                    <dd className="whitespace-pre-line break-words font-bold leading-snug">{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {missing.length > 0 && !ask && (
              <p className={cn("text-sm text-muted-foreground", filled.length > 0 && "mt-3")}>
                {filled.length > 0 ? `Pwede pang idagdag: ${missing.join(", ")}` : topic.whenEmpty}
              </p>
            )}
          </section>
        )
      })}
    </div>
  )
}
