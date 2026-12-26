import Link from "next/link"

/** The way back up, in the header's row. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} prefetch={false} className="-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-2 font-bold print:hidden">
      <svg viewBox="0 0 16 16" className="size-[18px] shrink-0" aria-hidden="true">
        <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="truncate">{children}</span>
    </Link>
  )
}
