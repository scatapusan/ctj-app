import type { VersionId } from "@/lib/bible/versions"

/** What people call them. The new King James first, or it would be the old one. */
const CALLED: [id: VersionId, names: string][] = [
  ["niv", "niv|new international"],
  ["nlt", "nlt|new living(?: translation)?"],
  ["esv", "esv|english standard"],
  ["nkjv", "nkjv|new king james"],
  ["kjv", "kjv|king james"],
  ["nasb", "nasb|new american standard"],
  ["amp", "amp|amplified"],
  ["mbb", "mbb(?:tag|05)?|magandang balita"],
  // 'Ang salita ng Diyos ay buhay' is a verse, so its whole name isn't here.
  ["asnd", "asnd|tagalog|filipino(?=\\s+(?:bible|version))"],
  ["bsb", "bsb|berean standard|berean(?= bible)"],
]
const AND_SO_ON = "(?:\\s+(?:bible|version|biblia|translation))*"
const patterns = CALLED.map(([id, names]) => ({
  id,
  alone: new RegExp(`^(?:the\\s+)?(?:holy\\s+)?(?:(?:bible|biblia)\\s+(?:in\\s+|na\\s+)?)?(?:${names})${AND_SO_ON}$`, "i"),
  behind: new RegExp(`^(.*?\\S)[\\s,]+\\(?(?:(?:in|sa)\\s+)?(?:the\\s+|ang\\s+)?(?:${names})${AND_SO_ON}\\)?$`, "i"),
  before: new RegExp(`^(?:${names})${AND_SO_ON}[\\s:,]+(.+)$`, "i"),
}))

/** 'niv', 'John 3:16 KJV' or 'king james holy ghost': the Bible somebody names in the search box, and what's left to look for. */
export function versionNamedIn(typed: string): { id: VersionId | null; rest: string } {
  const q = typed.trim()
  for (const { id, alone, behind, before } of patterns) {
    if (alone.test(q)) return { id, rest: "" }
    const rest = (behind.exec(q) ?? before.exec(q))?.[1]
    if (rest) return { id, rest: rest.trim() }
  }
  return { id: null, rest: q }
}
