import { EventPrint } from "@/components/brand/event-print"
import { isAnswered } from "@/components/public/pray/glad"
import { IPrayed } from "@/components/public/pray/i-prayed"
import type { Prayed } from "@/components/public/pray/on-this-phone"
import { howFar } from "@/lib/manila"
import type { PrayerUpdate, WallPrayer } from "@/lib/prayer-types"
import { cn } from "@/lib/utils"

/** Said in one breath, it's big. A long one is set for reading. */
export function sizeOf({ length }: string): string {
  if (length <= 60) return "text-[1.75rem] font-extrabold leading-[1.14] tracking-[-0.015em]"
  if (length <= 150) return "text-[1.375rem] font-extrabold leading-[1.25] tracking-[-0.01em]"
  if (length <= 320) return "text-[1.1875rem] font-bold leading-[1.42]"
  return "text-[1.0625rem] font-semibold leading-[1.55]"
}

export const AnsweredPlate = ({ className }: { className?: string }) => (
  <span className={cn("rounded-lg border-2 border-foreground bg-background px-3 py-1.5 text-xl font-black leading-none tracking-[-0.01em] text-foreground", className)}>
    God answered
  </span>
)

/** White asks, cream gives thanks, ink is from the leaders. The same on the wall and where leaders read them. */
export const colorsOf = ({ fromLeaders, kind }: Pick<WallPrayer, "fromLeaders" | "kind">) =>
  fromLeaders ? "on-ink bg-foreground text-background print:bg-card print:text-foreground" : kind === "thanks" ? "bg-secondary" : "bg-card"

/**
 * A prayer on the wall, the way somebody would say it. The only ones with a
 * print are the answered ones, and each has its own.
 */
export function PrayerCard({ prayer, prayed, today }: { prayer: WallPrayer; prayed: Prayed; today: string }) {
  const { id, kind, words, day, fromLeaders, updates } = prayer
  const answered = isAnswered(prayer)
  const quiet = fromLeaders ? "text-on-ink" : "text-muted-foreground"
  return (
    <article
      className={cn("break-inside-avoid overflow-hidden rounded-2xl border-2 border-foreground", colorsOf(prayer))}
    >
      {answered && (
        <div className="relative border-b-2 border-foreground">
          <EventPrint seed={id} width={360} height={104} tile={26} pivotAt={[0.84, 0.2]} className="h-[5.75rem]" />
          <AnsweredPlate className="absolute bottom-3.5 left-3.5" />
        </div>
      )}
      <div className="px-4 pb-3 pt-3.5">
        {(fromLeaders || kind === "thanks") && (
          <p className={cn("mb-1.5 text-[0.9375rem] font-bold", fromLeaders ? "text-primary" : "text-accent")}>
            {fromLeaders ? "From the leaders" : "Thanking God"}
          </p>
        )}
        <p className={cn("whitespace-pre-line break-words [text-wrap:pretty]", sizeOf(words))}>{words}</p>
        {updates.length > 0 && (
          <ul className="mt-4 space-y-3.5">
            {updates.map((update, i) => (
              <li key={i}>
                <Update update={update} today={today} dark={fromLeaders} />
              </li>
            ))}
          </ul>
        )}
        {prayed.andAnswered(prayer) && <p className="mt-3.5 text-[1.0625rem] font-extrabold">You prayed for this.</p>}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className={cn("whitespace-nowrap text-[0.9375rem] font-semibold", quiet)}>{howFar(day, today)}</p>
          <IPrayed prayer={prayer} prayed={prayed.has(prayer)} dark={fromLeaders} />
        </div>
      </div>
    </article>
  )
}

function Update({ update: { words, answered, day }, today, dark }: { update: PrayerUpdate; today: string; dark: boolean }) {
  return (
    <div className={answered ? "rounded-xl bg-primary px-3.5 pb-3.5 pt-2.5 text-foreground" : cn("border-l-4 pl-3.5", dark ? "border-ink-line" : "border-border")}>
      <p className={cn("text-[0.9375rem] font-semibold", !answered && (dark ? "text-on-ink" : "text-muted-foreground"))}>
        {answered ? "" : "Update, "}
        {answered ? howFar(day, today) : howFar(day, today).toLowerCase()}
      </p>
      <p className={cn("mt-0.5 whitespace-pre-line break-words", answered ? sizeOf(words) : "text-[1.0625rem] font-semibold leading-[1.45]")}>{words}</p>
    </div>
  )
}
