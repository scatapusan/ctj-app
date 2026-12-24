"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { CarePerson } from "@/lib/api-types"

const PAGE = 10

/** Ten at a time. Nobody messages forty people in one sitting. */
export function PeopleList({ people, card }: { people: CarePerson[]; card: (person: CarePerson) => React.ReactNode }) {
  const [shown, setShown] = useState(PAGE)
  const more = Math.min(PAGE, people.length - shown)
  return (
    <>
      <ul className="space-y-2.5">{people.slice(0, shown).map(card)}</ul>
      {more > 0 && (
        <Button variant="outline" className="mt-3 w-full" onClick={() => setShown(shown + PAGE)}>
          Show {more} more
        </Button>
      )}
    </>
  )
}
