"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState, useTransition } from "react"
import { useMyBible } from "@/components/public/bible/my-bible"
import type { Book } from "@/lib/bible/books"
import { newNumber, searchHref, typedCookie } from "@/lib/bible/typed"
import { understand } from "@/lib/bible/understand"

/** Everything that people say when something hurts. It's big, so it comes while they type. */
export const loadPhrases = () => import("@/lib/bible/hurts")
/** On weak signal it may still be on its way. Then the words stay out of the address, to be sure. */
const LONG_ENOUGH_MS = 1_500

async function isAboutThem(q: string): Promise<boolean> {
  // A place in the Bible says nothing about anybody.
  if (understand(q)) return false
  const late = new Promise<true>((resolve) => setTimeout(() => resolve(true), LONG_ENOUGH_MS))
  return Promise.race([loadPhrases().then(({ isPersonal }) => isPersonal(q)), late]).catch(() => true)
}

/** The number for an address without the words. Undefined in a browser that keeps no cookies: then the way to help is worth more. */
function putAside(q: string): string | undefined {
  const own = newNumber()
  document.cookie = typedCookie(own, q, window.location.protocol === "https:")
  return document.cookie.includes(`=${own}.`) ? own : undefined
}

/** Looks for words in the Bible, and only puts them in the address when they aren't about whoever types them (lib/bible/typed.ts). */
export function useSearch() {
  const router = useRouter()
  const bible = useMyBible()
  const [isListening, setIsListening] = useState(false)
  const [isOnItsWay, start] = useTransition()
  const look = useCallback(
    async (q: string, { part, replace = false }: { part?: Book["part"]; replace?: boolean } = {}) => {
      setIsListening(true)
      const own = (await isAboutThem(q)) ? putAside(q) : undefined
      setIsListening(false)
      start(() => router[replace ? "replace" : "push"](searchHref({ q, own, part, bible })))
    },
    [router, bible],
  )
  return { look, looking: isListening || isOnItsWay }
}

/** The same words in half of the Bible, or others that are nearly the same. */
export function SearchLink({ q, part, replace, ...link }: { q: string; part?: Book["part"] } & Omit<React.ComponentProps<typeof Link>, "href" | "onClick">) {
  const { look } = useSearch()
  return (
    <Link
      href={searchHref({ q, part })}
      prefetch={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        void look(q, { part, replace })
      }}
      {...link}
    />
  )
}

/** They came with the words in the address: from an old link, or in a new tab. */
export function OutOfTheAddress({ q, part }: { q: string; part?: Book["part"] }) {
  const bible = useMyBible()
  useEffect(() => {
    const own = putAside(q)
    if (own) window.history.replaceState(null, "", searchHref({ q, own, part, bible }))
  }, [q, part, bible])
  return null
}
