import { filipinoWeekday, parseDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

const MONTHS = [
  "Enero", "Pebrero", "Marso", "Abril", "Mayo", "Hunyo",
  "Hulyo", "Agosto", "Setyembre", "Oktubre", "Nobyembre", "Disyembre",
]
export const SHORT_MONTHS = ["Ene", "Peb", "Mar", "Abr", "May", "Hun", "Hul", "Ago", "Set", "Okt", "Nob", "Dis"]

/** Weekday, big number, month. Reads as one date to a screen reader. */
export function DatePlate({ day, size = "md", className }: { day: string; size?: "sm" | "md"; className?: string }) {
  const date = parseDay(day)
  if (!date) return null
  const month = date.getUTCMonth()
  const full = `${filipinoWeekday(day)}, ${date.getUTCDate()} ${MONTHS[month]}`
  return (
    <time
      dateTime={day}
      aria-label={full}
      className={cn(
        "inline-block border-2 border-foreground bg-background font-extrabold leading-none text-foreground",
        size === "md" ? "rounded-lg px-3 pb-2 pt-1.5 text-[13px]" : "rounded-md px-2 pb-1.5 pt-1 text-xs",
        className,
      )}
    >
      <span aria-hidden="true" className="block">
        {size === "md" ? filipinoWeekday(day) : filipinoWeekday(day).slice(0, 3)}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "block font-black tabular-nums tracking-[-0.03em]",
          size === "md" ? "mt-0.5 text-[2.75rem]" : "my-px text-2xl",
        )}
      >
        {date.getUTCDate()}
      </span>
      <span aria-hidden="true" className="block">
        {size === "md" ? MONTHS[month] : SHORT_MONTHS[month]}
      </span>
    </time>
  )
}
