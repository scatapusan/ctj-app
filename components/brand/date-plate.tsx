import { monthName, parseDay, weekday } from "@/lib/manila"
import { cn } from "@/lib/utils"

/**
 * Weekday, big number, month. A screen reader gets it as one date, in words. The
 * small one sits in a strip or a row, so its letters only grow as far as it goes.
 */
export function DatePlate({ day, size = "md", className }: { day: string; size?: "sm" | "md"; className?: string }) {
  const date = parseDay(day)
  if (!date) return null
  const length = size === "md" ? "long" : "short"
  return (
    <time
      dateTime={day}
      className={cn(
        "relative inline-block border-2 border-foreground bg-background font-extrabold leading-none text-foreground",
        size === "md" ? "rounded-lg px-3 pb-2 pt-1.5 text-[min(0.8125rem,18px)]" : "rounded-md px-2 pb-1.5 pt-1 text-[min(0.75rem,15px)]",
        className,
      )}
    >
      <span className="sr-only">{`${weekday(day)}, ${monthName(day)} ${date.getUTCDate()}`}</span>
      <span aria-hidden="true" className="block">
        {weekday(day, length)}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "block font-black tabular-nums tracking-[-0.03em]",
          size === "md" ? "mt-0.5 text-[2.75rem]" : "my-[5px] text-[min(1.5rem,30px)]",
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
