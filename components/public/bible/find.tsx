"use client"

import { useState } from "react"
import { useMyBible } from "@/components/public/bible/my-bible"
import { loadPhrases } from "@/components/public/bible/load-phrases"
import { useSearch } from "@/components/public/bible/search-for"
import { opensWithoutSignal } from "@/components/public/offline/worker"
import { HelpRow } from "@/components/public/pray/help-row"
import { fieldClass } from "@/components/ui/input"
import { lookUpHref } from "@/lib/bible/refs"
import { understand } from "@/lib/bible/understand"
import { versionNamedIn } from "@/lib/bible/version-named"
import { inVersion } from "@/lib/bible/versions"
import { isBack, noSignal } from "@/lib/signal"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** A plain form that works before our code arrives (app/bible/find). After that it stays on the page, and says that it's looking. */
export function Find({ q, longest }: { q: string; longest: number }) {
  const { look, looking } = useSearch()
  const [noAnswer, setNoAnswer] = useState(false)
  const mine = useMyBible()

  async function find(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const field = event.currentTarget.elements.namedItem("q") as HTMLInputElement
    // Puts the keyboard away. It lies over what's found.
    field.blur()
    if (noSignal()) {
      // Only the server can search, but a passage may be on this phone.
      const refs = understand(field.value)
      const there = refs && inVersion(lookUpHref(refs), versionNamedIn(field.value).id ?? mine)
      if (there && (await opensWithoutSignal(there))) return window.location.assign(there)
      if (!(await isBack())) {
        // Whoever typed what hurts would have seen who to call. That needs no signal.
        setNoAnswer(true)
        return toast.info("No signal", { description: "You can search when it's back." })
      }
    }
    setNoAnswer(false)
    void look(field.value)
  }

  return (
    <>
      <form action="/bible/find" method="post" role="search" onSubmit={find} className="relative">
        <input
          type="search"
          name="q"
          defaultValue={q}
          onFocus={() => void loadPhrases().catch(() => {})}
          required
          maxLength={longest}
          aria-label="Find a verse"
          placeholder="John 3:16, or a word"
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="search"
          className={cn(fieldClass, "h-14 pr-16 text-lg [&::-webkit-search-cancel-button]:hidden")}
        />
        <button
          type="submit"
          aria-label="Search"
          aria-busy={looking}
          className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border-2 border-edge bg-primary text-primary-foreground hover:bg-primary-hover"
        >
          {looking ? (
            <span aria-hidden="true" className="size-4 animate-spin rounded-full border-[3px] border-current border-t-transparent" />
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5">
              <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
              <path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </form>
      {noAnswer && <HelpRow />}
    </>
  )
}
