"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import type { CarePerson } from "@/lib/api-types"

const PAGE = 10

/** Ten at a time. Nobody messages forty people in one sitting. */
export function PeopleList({ people, card }: { people: CarePerson[]; card: (person: CarePerson) => React.ReactNode }) {
  const [shown, setShown] = useState(PAGE)
  const more = Math.min(PAGE, people.length - shown)

  // The button goes away after the last of them, so the cursor goes on to the first new one.
  const list = useRef<HTMLUListElement>(null)
  const before = useRef(shown)
  useEffect(() => {
    if (shown > before.current) list.current?.children[before.current]?.querySelector("button")?.focus()
    before.current = shown
  }, [shown])

  return (
    <>
      <ul ref={list} className="space-y-2.5">
        {people.slice(0, shown).map(card)}
      </ul>
      {more > 0 && (
        <Button variant="outline" className="mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
          Show {more} more
        </Button>
      )}
    </>
  )
}
