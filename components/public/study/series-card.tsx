"use client"

import { EventPrint } from "@/components/brand/event-print"

/** Which ones were left open, so that Back from a lesson finds the list as it was. */
const opened = new Set<string>()

/** A series: what it's for, and its lessons in order, one tap away. */
export function SeriesCard({
  id,
  name,
  tag,
  about,
  seed,
  count,
  open,
  children,
}: {
  /** To remember it by. */
  id: string
  name: string
  tag?: React.ReactNode
  about?: string
  /** Its first lesson, whose print it wears. */
  seed: string
  count: number
  /** To begin with. */
  open: boolean
  /** Its lessons, each in an <li>. */
  children: React.ReactNode
}) {
  return (
    <details
      open={open || opened.has(id)}
      onToggle={(event) => (event.currentTarget.open ? opened.add(id) : opened.delete(id))}
      className="panel group overflow-hidden"
    >
      <summary className="flex cursor-pointer list-none items-stretch -outline-offset-4 hover:bg-secondary [&::-webkit-details-marker]:hidden">
        <span className="relative grid w-[88px] shrink-0 place-items-center border-r-2 border-foreground">
          <EventPrint seed={seed} width={88} height={112} tile={17} pivot={0.9} className="absolute inset-0" />
          <span className="relative my-4 min-w-14 rounded-md border-2 border-foreground bg-background px-1.5 pb-1.5 pt-1 text-center text-[min(0.75rem,15px)] font-extrabold leading-none">
            <span className="block text-[min(1.5rem,30px)] font-black tabular-nums leading-none tracking-[-0.03em]">{count}</span>
            {count === 1 ? "lesson" : "lessons"}
          </span>
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="title-md break-words">{name}</h3>
              {tag}
            </span>
            {about && <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted-foreground">{about}</span>}
          </span>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180">
            <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <ol className="divide-y-2 divide-muted border-t-2 border-foreground">{children}</ol>
    </details>
  )
}
