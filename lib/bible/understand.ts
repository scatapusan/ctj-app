import { nearestBook, numberedBooks } from "@/lib/bible/books"
import { parseRefs, wholeChapter, type Ref } from "@/lib/bible/refs"

/** 'Read John 3:16', 'what does John 3:16 mean', 'ano ibig sabihin ng Juan 3:16'. */
const BEFORE = /^(?:(?:please\s+)?(?:read|open|find|explain|basahin)|what\s+(?:does|is)|whats|(?:the\s+)?meaning\s+of|ano(?:ng)?\s+(?:ang\s+)?(?:ibig\s+sabihin|kahulugan|meaning|sabi)\s+(?:ng|sa)|(?:bible\s+)?verse)\s+/i
/** 'John 3:16 meaning', or the Bible they use: 'john 3:16 niv', 'Juan 3:16 sa Tagalog'. */
const BIBLES = "niv|nlt|esv|n?kjv|msg|amp|csb|nasb|bsb|gnt|cev|mbb(?:tag|05)?|rtpv(?:05)?|asnd|abtag|adb|tagalog|filipino|english"
const AFTER = new RegExp(`(?:[\\s,]+\\(?(?:(?:in|sa)\\s+)?(?:${BIBLES}|means?|meaning|says?|explained|explanation|ibig\\s+sabihin|kahulugan|please|po)\\)?)+$`, "i")

/** 'John chapter 3 verse 16' the way we write it. */
const inNumbers = (typed: string) =>
  typed
    .replace(/[“”"!?]+/g, " ")
    .trim()
    .replace(BEFORE, "")
    .replace(AFTER, "")
    .replace(/\b(?:chapter|chap|ch|kabanata)\.?\s*(?=\d)/gi, "")
    // 'John 3:16b' is the second half of it, and 'ff' is what comes after.
    .replace(/(\d)(?:ff?|[a-c])\b\.?(?=$|[\s,;&)])/gi, "$1")
    .replace(/(\d)[\s,]*(?:verses?|vers|ver|vs|vv?|talata|bersikulo)\.?\s*(?=\d)/gi, "$1:")
    .replace(/(\d)\s*\b(?:to|until|hanggang)\b\s*(?=\d)/gi, "$1-")
    // Several at once, the way people write them in a chat: 'John 3:16 and Rom 8:28', 'Prov 3:5 & 6', 'Isa 41:10 Phil 4:13'.
    .replace(/(\d)\s*,?\s*(?:\b(?:and|at)\b|&|\+|\/)\s*(?=[a-z]|[123]\s*[a-z]{2})/gi, "$1; ")
    .replace(/(\d)\s*,?\s*(?:\b(?:and|at)\b|&|\+|\/)\s*(?=\d)/gi, "$1, ")
    .replace(/([a-z]\.?\s*\d[\d:.,-]*)\s+(?=[a-z]{2}|[123]\s*[a-z]{2})/gi, "$1; ")
    .trim()

/** With a slip or two in a book's name put right. */
const spelledRight = (typed: string) =>
  typed.replace(/((?:^|[;,])\s*)((?:[123]\s*)?[^\d;,]+?)(?=\.?\s*\d)/g, (_, start: string, name: string) => `${start}${nearestBook(name)?.name ?? name}`)

/** What was typed in the search box, when it's a place in the Bible. It forgives more than parseRefs, which our own lessons go through. */
export function understand(asTyped: string): Ref[] | null {
  // The key beside the colon, and 'Juan 3,16' as the missal has it. With a space after it, 'John 3, 16' is two chapters.
  const typed = asTyped.trim().replace(/^(\D+\d+|[123]\D+\d+)[;,](?=\d+(?:-\d+)?$)/, "$1:")
  const plainly = inNumbers(typed)
  return parseRefs(typed) ?? parseRefs(plainly) ?? parseRefs(spelledRight(plainly))
}

/**
 * 'Jn 6, 35' is how a missal writes John 6:35. We write two chapters like that,
 * so 'John 3, 16' could be both: then it's the verse, or the chapters.
 */
export function asInAMissal(typed: string): { verse: Ref[]; orChapters: Ref[] | null } | null {
  const [, name, chapter, second, more = ""] = /^(\D+|[123]\D+)(\d+),\s+(\d+)(-\d+)?$/.exec(typed.trim()) ?? []
  const verse = name && understand(`${name}${chapter}:${second}${more}`)
  if (!verse) return null
  // Chapters go up, and there's no chapter 35 in John.
  return { verse, orChapters: Number(second) > Number(chapter) ? parseRefs(inNumbers(typed)) : null }
}

/** 'Corinthians 13:4' is in both letters, and 'Peter 5:7' only in the first. Not all of them have to be in the Bible. */
export function withoutItsNumber(typed: string): Ref[] {
  const [, name, numbers] = /^(\D+?)\.?\s*(\d.*)$/.exec(inNumbers(typed)) ?? []
  return name ? numberedBooks(name).flatMap((book) => parseRefs(`${book.name} ${numbers}`) ?? []) : []
}

/** There's no Psalm 151. It could be 15:1, but whoever types that is counting psalms. */
const JUST_BEYOND = 9

/** 'john 316' has no colon and no space, so it's every place that it could be. Not all of them have to be in the Bible. */
export function runTogether(typed: string): Ref[] {
  const [, name, digits] = /^(.*\D)\s*(\d{3,5})$/.exec(inNumbers(typed)) ?? []
  const book = name && nearestBook(name)
  if (!book || (Number(digits) > book.chapters && Number(digits) <= book.chapters + JUST_BEYOND)) return []
  return [1, 2, 3].flatMap((long) => {
    const [chapter, verse] = [Number(digits.slice(0, long)), digits.slice(long)]
    if (!verse || verse.startsWith("0") || chapter > book.chapters) return []
    return [{ ...wholeChapter(book, chapter), verse: Number(verse), toVerse: Number(verse) }]
  })
}
