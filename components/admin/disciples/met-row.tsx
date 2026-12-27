import { EventPrint } from "@/components/brand/event-print"
import { PassageName } from "@/components/public/study/passage-name"
import { cn } from "@/lib/utils"

/** One time people met: the lesson's own print, the day, and what they read. */
export function MetRow({
  day,
  beside,
  study,
  passage,
  under,
  action,
}: {
  day: string
  /** After the day: where, or with whom. */
  beside?: string | null
  study: { slug: string; title: string } | null | undefined
  passage: string | null
  /** Who was there. */
  under?: string
  action?: React.ReactNode
}) {
  const seed = study?.slug ?? passage
  return (
    <div className="flex items-start gap-3 leading-snug">
      <span aria-hidden="true" className={cn("mt-0.5 size-10 shrink-0 overflow-hidden rounded-lg border-2 border-foreground", !seed && "border-dashed")}>
        {seed && <EventPrint seed={seed} width={40} height={40} tile={11} pivot={0.62} className="h-full" />}
      </span>
      <div className="min-w-0 flex-1 break-words text-[0.9375rem]">
        <p>
          <strong className="inline-block text-base font-extrabold first-letter:uppercase">{day}</strong> {beside && <span className="text-muted-foreground">{beside}</span>}
        </p>
        {study && <p className="font-bold">{study.title}</p>}
        {passage && (
          <p>
            <PassageName passage={passage} />
          </p>
        )}
        {under && <p className="mt-0.5 text-sm text-muted-foreground">{under}</p>}
      </div>
      {action}
    </div>
  )
}
