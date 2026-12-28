import type { ChapterText, Verse } from "@/lib/bible/text"
import { cn } from "@/lib/utils"

/** Verses that belong together: a paragraph each, or in poetry a line each. */
function groups({ verses, poem }: ChapterText): Verse[][] {
  if (poem) return verses.map((verse) => [verse])
  const paragraphs: Verse[][] = []
  for (const verse of verses) {
    if (verse.starts || paragraphs.length === 0) paragraphs.push([verse])
    else paragraphs.at(-1)!.push(verse)
  }
  return paragraphs
}

/** What goes above each part, when there's more than one: another chapter, or the same one further down. */
function heading(parts: ChapterText[], i: number): string | null {
  if (i > 0 && parts[i - 1].number === parts[i].number) return `Go on at verse ${parts[i].verses[0].n}`
  return parts.some(({ number }) => number !== parts[0].number) ? `Chapter ${parts[i].number}` : null
}

/** For words that can be tapped, a verse at a time. */
export interface Choosing {
  isChosen: (part: ChapterText, verse: number) => boolean
  onTap: (part: ChapterText, verse: number) => void
}

/** Bible text, set for reading: wide lines, small verse numbers, paragraphs where they belong. */
export function Passage({
  parts,
  isMarked,
  choosing,
  lang,
  className,
}: {
  parts: ChapterText[]
  /** The verses that a link was about. */
  isMarked?: (verse: Verse) => boolean
  choosing?: Choosing
  /** When it isn't English. */
  lang?: string
  className?: string
}) {
  return (
    <div lang={lang} className={cn("space-y-6 break-words text-[length:var(--reading,1.1875rem)] leading-[1.7]", className)}>
      {parts.map((chapter, i) => (
        <div key={i} className={chapter.poem ? "space-y-1.5" : "space-y-4"}>
          {heading(parts, i) && <p className="text-[0.9375rem] font-extrabold text-muted-foreground">{heading(parts, i)}</p>}
          {chapter.title && <p className="text-[0.9375rem] font-semibold leading-snug text-muted-foreground">{chapter.title}</p>}
          {groups(chapter).map((verses) => (
            <p key={verses[0].n} className={chapter.poem ? "pl-7 -indent-7" : undefined}>
              {verses.map((verse) => (
                <VerseWords
                  key={verse.n}
                  verse={verse}
                  marked={isMarked?.(verse)}
                  chosen={choosing?.isChosen(chapter, verse.n)}
                  onTap={choosing && (() => choosing.onTap(chapter, verse.n))}
                />
              ))}
            </p>
          ))}
        </div>
      ))}
    </div>
  )
}

function VerseWords({ verse, marked, chosen, onTap }: { verse: Verse; marked?: boolean; chosen?: boolean; onTap?: () => void }) {
  const [first] = verse.text.split(" ", 1)
  const number = verse.to ? `${verse.n}-${verse.to}` : verse.n
  return (
    <span
      data-verse={verse.n}
      // Holding the words to select them, the way it's done anywhere else, isn't a tap.
      onClick={onTap && (() => window.getSelection()?.type !== "Range" && onTap())}
      className={cn(
        "rounded-sm box-decoration-clone",
        onTap && "cursor-pointer",
        marked && "bg-secondary",
        chosen && "underline decoration-2 underline-offset-[5px]",
      )}
    >
      {/* A number stays with its first word, or it's left behind at the end of a line. */}
      <span className="whitespace-nowrap">
        <sup className="mr-1 select-none text-[0.68em] font-extrabold tabular-nums text-muted-foreground">
          {/* It's the real button. The words do the same, because that's where people tap. */}
          {onTap ? (
            <button type="button" aria-pressed={chosen} aria-label={`Verse ${number}`}>
              {number}
            </button>
          ) : (
            number
          )}
        </sup>
        {first}
      </span>
      {verse.text.slice(first.length)}{" "}
    </span>
  )
}
