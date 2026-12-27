import { useEffect, useRef, useState } from "react"

/**
 * What somebody has said on a page, for as long as this tab is open. When they
 * come Back to it, Next puts up the copy that it has, from before they said it:
 * "Are you here?", to somebody who's in.
 *
 * `page` is one that the server made: about what, and when. So a new one starts
 * with what the server knows. It's only in memory, and gone when the page is
 * loaded again.
 */
const said = new Map<string, unknown>()

export const saidOn = <T,>(page: string | undefined) => (page === undefined ? undefined : (said.get(page) as T | undefined))
/** Without a value there's nothing to remember anymore. */
export function noteSaid(page: string | undefined, value: unknown): void {
  if (page === undefined) return
  if (value === undefined) said.delete(page)
  else said.set(page, value)
}

/** The server has sent the page anew under it, so it has another name from now on, and Next keeps that one for Back. */
export function useCarriesOn(...pages: (string | undefined)[]) {
  const before = useRef(pages)
  useEffect(() => {
    pages.forEach((page, i) => {
      const had = saidOn(before.current[i])
      if (page !== before.current[i] && had !== undefined && saidOn(page) === undefined) noteSaid(page, had)
    })
    before.current = pages
  })
}

/** Like useState, and it's still that way when they come Back, or when the server has sent this page anew under it. */
export function useSaid<T>(page: string | undefined, fromTheServer: T) {
  const state = useState<T>(() => saidOn<T>(page) ?? fromTheServer)
  const [value] = state
  const given = useRef(fromTheServer)
  useEffect(() => {
    if (value !== given.current) noteSaid(page, value)
  }, [page, value])
  return state
}
