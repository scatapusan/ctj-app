"use client"

import { useLinkStatus } from "next/link"
import { Chevron } from "@/components/public/check-in/chevron"

const Spinner = () => <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-[3px] border-current border-t-transparent" />

/** Goes inside a link. On weak signal the next page takes a while, and this says the tap was heard. */
export function OnTheWay({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus()
  return (
    <>
      {pending && <Spinner />}
      {children}
    </>
  )
}

/** The same at the end of a row or a card, in place of its arrow. */
export const ArrowOnTheWay = () => (useLinkStatus().pending ? <Spinner /> : <Chevron />)
