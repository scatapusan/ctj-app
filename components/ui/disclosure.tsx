import * as React from "react"

import { cn } from "@/lib/utils"

/** Something most people don't need yet, one tap away. */
export function Disclosure({
  id,
  title,
  detail,
  defaultOpen,
  className,
  children,
}: {
  /** For a link to it. */
  id?: string
  title: React.ReactNode
  /** Quiet text on the right, such as a count. */
  detail?: React.ReactNode
  defaultOpen?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <details id={id} open={defaultOpen} className={cn("group", className)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg [&::-webkit-details-marker]:hidden">
        <span className="title-md">{title}</span>
        <span className="flex items-center gap-2 text-[0.9375rem] font-bold text-muted-foreground">
          {detail}
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 text-foreground group-open:rotate-180">
            <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  )
}
