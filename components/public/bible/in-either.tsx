"use client"

import { FilterChips } from "@/components/ui/choice"
import { keep, useKept } from "@/lib/bible/on-this-phone"
import { FIRST, TAGALOG } from "@/lib/bible/versions"

/** Whether Bible words outside the reader are in Tagalog on this phone: what somebody chose in a lesson, or else the Bible they read in. */
export function useInTagalog(): boolean {
  const chosen = useKept("ctj-lessons-in")
  const readsIn = useKept("ctj-bible-in")
  return (chosen ?? readsIn) === TAGALOG
}

const LANGUAGES = [
  { value: FIRST, label: "English" },
  { value: TAGALOG, label: "Tagalog" },
]

/**
 * The same passage in English and in Tagalog, one at a time, for a table that
 * talks in both. What's chosen goes for every lesson on this phone. `tagalog` is
 * null when that Bible counts its verses another way. `follows` is for whatever
 * changes along with it, and has no buttons of its own.
 */
export function InEither({ english, tagalog, follows }: { english: React.ReactNode; tagalog: React.ReactNode | null; follows?: boolean }) {
  const inTagalog = useInTagalog()
  if (!tagalog) return english
  return (
    <>
      {!follows && <FilterChips label="Language" value={inTagalog ? TAGALOG : FIRST} onChange={(id) => keep("ctj-lessons-in", id)} options={LANGUAGES} className="mb-3" />}
      {inTagalog ? tagalog : english}
    </>
  )
}
