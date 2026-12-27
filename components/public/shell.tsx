import Link from "next/link"
import { Mark } from "@/components/brand/mark"
import { LookSheet } from "@/components/look/pick-a-look"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { StillLoading } from "@/components/public/still-loading"
import { PublicLinks, PublicTabs, type PublicTab } from "@/components/public/tabs"
import { cn } from "@/lib/utils"

/**
 * The frame around every public page: one 56px row at the top, the church's
 * name at the bottom, nothing else competing with the question on screen.
 */
export function PublicShell({
  back,
  action,
  tab,
  wide,
  className,
  children,
}: {
  /** Replaces the logo with a way back. */
  back?: React.ReactNode
  /** Right side of the header. Leave out for the Leaders link; null for nothing. */
  action?: React.ReactNode | null
  /** Which of the main places this is. Gives it the tab bar. Leave out inside a flow. */
  tab?: PublicTab
  /** Let the page spread out on a laptop. Off for forms, which read best as a column. */
  wide?: boolean
  className?: string
  children: React.ReactNode
}) {
  // The places along the top need the width, also above a page that's a column.
  const broad = wide || tab !== undefined
  return (
    <StayWithoutSignal className={cn("mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 print:block print:max-w-none print:px-0", broad && "lg:max-w-5xl lg:px-8")}>
      <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-3">
        {back ?? (
          <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-lg">
            <Mark />
            <span className="font-extrabold leading-tight">
              CTJCC Marikina
              <span className="block text-xs font-semibold text-muted-foreground">Youth &amp; Young Adults</span>
            </span>
          </Link>
        )}
        {tab && <PublicLinks current={tab} />}
        {action === undefined ? (
          <Link href="/admin/login" prefetch={false} className="inline-flex min-h-11 items-center px-1 text-sm font-bold print:hidden">
            Leaders
          </Link>
        ) : (
          action
        )}
      </header>
      <main className={cn("flex-1 pb-8 pt-1", broad && !wide && "lg:mx-auto lg:w-full lg:max-w-md", className)}>{children}</main>
      <StillLoading />
      <footer
        className={cn(
          "shrink-0 pt-4 text-center text-xs font-semibold text-muted-foreground print:hidden",
          tab ? "room-for-tabs pb-24 lg:pb-6" : "pb-6",
        )}
      >
        <p>Come To Jesus Community Church of Marikina</p>
        {tab && (
          <Link
            href="/install"
            prefetch={false}
            className="mr-5 inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground [@media(display-mode:standalone)]:hidden"
          >
            Put CTJ on your phone
          </Link>
        )}
        {/* The front page has them to look at. */}
        {tab && tab !== "home" && <LookSheet className="mr-5 inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">Pick your look</LookSheet>}
        <Link href="/privacy" prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">
          Privacy policy
        </Link>
      </footer>
      {tab && <PublicTabs current={tab} />}
    </StayWithoutSignal>
  )
}

/** The Back control for the header row. */
export function BackButton({ onClick, label = "Back", disabled }: { onClick: () => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-base font-bold disabled:text-muted-foreground print:hidden"
    >
      <svg viewBox="0 0 16 16" className="size-[18px]" aria-hidden="true">
        <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </button>
  )
}
