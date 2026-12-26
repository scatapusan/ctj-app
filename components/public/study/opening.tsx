"use client"

import { useLinkStatus } from "next/link"

/**
 * Inside a link: a ring, from the tap until the page is there, and before that
 * whatever usually has its place. On weak signal it takes a while, and with
 * nothing to see people tap again.
 */
export function Opening({ children }: { children?: React.ReactNode }) {
  const { pending } = useLinkStatus()
  if (!pending) return children
  return <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-[3px] border-current border-t-transparent" />
}
