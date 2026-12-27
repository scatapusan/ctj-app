"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { loadPhrases } from "@/components/public/bible/load-phrases"
import { useMyBible, useNamedBible } from "@/components/public/bible/my-bible"
import type { Book } from "@/lib/bible/books"
import { newNumber, searchHref, typedCookie } from "@/lib/bible/typed"
import { understand } from "@/lib/bible/understand"
import { versionById, type VersionId } from "@/lib/bible/versions"

/** On weak signal the phrases may still be on their way. Then the words stay out of the address, to be sure. */
const LONG_ENOUGH_MS = 1_500

async function isAboutThem(q: string): Promise<boolean | "don't know"> {
  // A place in the Bible says nothing about anybody.
  if (understand(q)) return false
  const late = new Promise<"don't know">((resolve) => setTimeout(() => resolve("don't know"), LONG_ENOUGH_MS))
  return Promise.race([loadPhrases().then(({ isPersonal }) => isPersonal(q)), late]).catch(() => "don't know" as const)
}

/** Only on weak signal. With nothing in it about them, the words can go in the address after all: then it can be loaded again, and sent to somebody. */
async function putBack(own: string, { q, part, bible }: { q: string; part?: Book["part"]; bible: VersionId }) {
  const isAbout = await loadPhrases().then(
    ({ isPersonal }) => isPersonal(q),
    () => true,
  )
  // The page itself may still be on its way.
  for (let tries = 0; !isAbout && tries < 40; tries++) {
    if (new URLSearchParams(window.location.search).get("own") === own) return window.history.replaceState(null, "", searchHref({ q, part, bible }))
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}

/**
 * The number for an address without the words. Undefined in a browser that keeps
 * no cookies: then the way to help is worth more. Whether this one was kept can't
 * be read back: it's only for /bible, and to the browser a page is still where it
 * was loaded, so to somebody who came from the front page it looks as if it wasn't.
 */
function putAside(q: string): string | undefined {
  if (!navigator.cookieEnabled) return undefined
  const own = newNumber()
  document.cookie = typedCookie(own, q, window.location.protocol === "https:")
  return own
}

/** Looks for words in the Bible, and only puts them in the address when they aren't about whoever types them (lib/bible/typed.ts). */
export function useSearch() {
  const router = useRouter()
  const bible = useMyBible()
  const [isListening, setIsListening] = useState(false)
  const [isOnItsWay, start] = useTransition()
  /** The search that counts: the last one, and none anymore once they've gone somewhere else. */
  const last = useRef(0)
  useEffect(() => () => void (last.current = -1), [])
  const look = useCallback(
    async (q: string, { part, replace = false }: { part?: Book["part"]; replace?: boolean } = {}) => {
      const mine = ++last.current
      // On weak signal they may have tapped on Pray by the time we know, and that page is on its way.
      const elsewhere = ({ target }: Event) => {
        if (last.current !== mine || !(target instanceof Element) || !target.closest("a")) return
        last.current++
        setIsListening(false)
      }
      window.addEventListener("click", elsewhere, true)
      setIsListening(true)
      const isPersonal = await isAboutThem(q)
      window.removeEventListener("click", elsewhere, true)
      if (last.current !== mine) return
      setIsListening(false)
      const own = isPersonal ? putAside(q) : undefined
      start(() => router[replace ? "replace" : "push"](searchHref({ q, own, part, bible })))
      if (own && isPersonal === "don't know") void putBack(own, { q, part, bible })
    },
    [router, bible],
  )
  return { look, looking: isListening || isOnItsWay }
}

/** The same words in half of the Bible, or others that are nearly the same. */
export function SearchLink({ q: words, part, replace, ...link }: { q: string; part?: Book["part"] } & Omit<React.ComponentProps<typeof Link>, "href" | "onClick">) {
  const { look } = useSearch()
  const named = useNamedBible()
  // 'Lord KJV', in the Old Testament, is still in the KJV.
  const q = named ? `${words} ${versionById(named).short}` : words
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
    if (!own) return
    window.history.replaceState(null, "", searchHref({ q, own, part, bible }))
    // That's in the history as well.
    document.title = document.title.replace(/^.*(?= · )/, "Bible")
  }, [q, part, bible])
  return null
}
