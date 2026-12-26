"use client"

import { useLinkStatus } from "next/link"

/** Goes inside a link. On weak signal the next page takes a while, and this says the tap was heard. */
export function OnTheWay({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus()
  return (
    <>
      {pending && <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-[3px] border-current border-t-transparent" />}
      {children}
    </>
  )
}
