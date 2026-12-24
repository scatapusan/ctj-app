import { monthName, parseDay, weekday } from "@/lib/manila"
import { cn } from "@/lib/utils"

/** Weekday, big number, month. Reads as one date to a screen reader. */
export function DatePlate({ day, size = "md", className }: { day: string; size?: "sm" | "md"; className?: string }) {
  const date = parseDay(day)
  if (!date) return null
  const length = size === "md" ? "long" : "short"
  return (
    <time
      dateTime={day}
      aria-label={`${weekday(day)}, ${monthName(day)} ${date.getUTCDate()}`}
      className={cn(
        "inline-block border-2 border-foreground bg-background font-extrabold leading-none text-foreground",
        size === "md" ? "rounded-lg px-3 pb-2 pt-1.5 text-[13px]" : "rounded-md px-2 pb-1.5 pt-1 text-xs",
        className,
      )}
    >
      <span aria-hidden="true" className="block">
        {weekday(day, length)}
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
        {monthName(day, length)}
      </span>
    </time>
  )
}
