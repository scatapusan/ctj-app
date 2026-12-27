import { formatRef, parseRefs } from "@/lib/bible/refs"
import { cn } from "@/lib/utils"

const PARTS = /^(.+?)(?: (\d[\d-]*)(?::(.+))?)?$/

/** 'John 15:1-11' as its book, its chapter and its verses. 'Psalm 23' has no verses, and 'Jude' not even a chapter. */
export function onAPlate(passage: string): { book: string; chapter?: string; verses?: string; more: boolean } | null {
  const refs = parseRefs(passage)
  if (!refs) return null
  const [, book, chapter, verses] = formatRef(refs[0]).match(PARTS)!
  return { book, chapter, verses, more: refs.length > 1 }
}

/**
 * Where to look in the Bible, the way a date plate says when. It goes on the
 * lesson's print. A decoration: the passage is always written beside it too. So
 * the small one, in a narrow strip, stays as it is for whoever has big letters.
 */
export function PassagePlate({ passage, size = "md", className }: { passage: string; size?: "sm" | "md"; className?: string }) {
  const plate = onAPlate(passage)
  if (!plate) return null
  const { book, chapter, verses, more } = plate
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block border-2 border-foreground bg-background text-center font-extrabold leading-none text-foreground",
        size === "md" ? "rounded-lg px-3 pb-2 pt-1.5 text-[min(0.8125rem,18px)]" : "rounded-md px-1 pb-1.5 pt-1 text-[0.75rem] tracking-tight",
        className,
      )}
    >
      <span className="block">{book}</span>
      {chapter && (
        <span
          className={cn(
            "block font-black tabular-nums tracking-[-0.03em]",
            size === "md" ? "mt-0.5 text-[2.75rem] leading-none" : "my-px text-[24px] leading-none",
          )}
        >
          {chapter}
        </span>
      )}
      {verses && <span className="block tabular-nums">{verses}</span>}
      {more && <span className="mt-0.5 block font-bold">and more</span>}
    </span>
  )
}
