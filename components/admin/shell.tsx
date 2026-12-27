"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  BookOpenText,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  Dices,
  DoorOpen,
  HandHeart,
  HeartHandshake,
  House,
  KeyRound,
  LogOut,
  MonitorPlay,
  MoreHorizontal,
  Palette,
  Smartphone,
  SquareArrowOutUpRight,
  UsersRound,
  Wrench,
} from "lucide-react"
import { ChangePinSheet } from "@/components/admin/change-pin-sheet"
import { useConsole } from "@/components/admin/console"
import { useSendLeftovers, WaitingLine } from "@/components/admin/door/waiting-line"
import { WaitingCount } from "@/components/admin/prayers/waiting"
import { TalkHost } from "@/components/admin/talking"
import { useKeyboardUp } from "@/lib/use-keyboard-up"
import { useSteadyTaps } from "@/components/admin/use-steady-taps"
import { Mark } from "@/components/brand/mark"
import { LookSheet } from "@/components/look/pick-a-look"
import { PrayingHands } from "@/components/brand/praying-hands"
import { opensWithoutSignal } from "@/components/public/offline/worker"
import { Sheet } from "@/components/ui/sheet"
import { api, messageOf } from "@/lib/api-client"
import { noteConsole } from "@/lib/left-the-console"
import { useCoversThePage } from "@/lib/open-sheets"
import { noSignal, useNoSignal } from "@/lib/signal"
import { toast } from "@/lib/toast"
import { useBackToClose } from "@/lib/use-back-to-close"
import { cn } from "@/lib/utils"

interface Destination {
  href: string
  label: string
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
}

/** Always under the thumb: two for the day itself, and two for every other day. */
const MAIN: Destination[] = [
  { href: "/admin", label: "Home", icon: House },
  { href: "/admin/checkin", label: "Door", icon: DoorOpen },
  { href: "/admin/members", label: "People", icon: UsersRound },
  { href: "/admin/disciples", label: "Disciples", icon: HeartHandshake },
]
const PRAYERS = "/admin/prayers"
const MORE: Destination[] = [
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/studies", label: "Lessons", icon: BookOpenText },
  { href: "/admin/follow-up", label: "Follow-ups", icon: HandHeart },
  { href: PRAYERS, label: "Prayers", icon: PrayingHands },
  { href: "/admin/attendance", label: "Records", icon: ClipboardList },
  { href: "/admin/games", label: "Groups and draws", icon: Dices },
  { href: "/admin/live", label: "Big screen", icon: MonitorPlay },
  { href: "/admin/guide", label: "Leaders' guide", icon: CircleHelp },
]
const ADMIN_ONLY: Destination = { href: "/admin/tools", label: "Admin tools", icon: Wrench }

/** As on the public pages: the labels are as big as five of them can get side by side. */
const tab = "flex min-h-[60px] flex-col items-center justify-center gap-1 text-[min(0.75rem,15px)] font-extrabold leading-[1.35]"

/** Two by two, so that all of More is in sight on a small phone. */
const sideBySide = "-mx-2 grid grid-cols-two"
const inMore =
  "flex min-h-12 items-center gap-2.5 rounded-xl px-2.5 py-1 text-left font-bold leading-tight -outline-offset-4 hover:bg-muted"

/** As long as anyone waits for a tab to open before tapping again. */
const tooLong = () => new Promise<false>((resolve) => setTimeout(() => resolve(false), 1500))

export function ConsoleShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { isAdmin, email, proof } = useConsole()
  const [moreOpen, setMoreOpen] = useState(false)
  const [changingPin, setChangingPin] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const more = isAdmin ? [...MORE, ADMIN_ONLY] : MORE
  const isHere = ({ href }: Destination) => (href === "/admin" ? pathname === href : pathname.startsWith(href))
  // Door mode is a full screen of its own on a phone: every pixel is a name.
  const atTheDoor = pathname.startsWith("/admin/checkin")
  // Where the keyboard squeezes the page, the tab bar would sit on top of it, over the first search result.
  const typing = useKeyboardUp()
  const { onClickCapture } = useSteadyTaps()
  // On all of the page: a message with Undo comes up outside of this frame, now and then right under the thumb.
  useEffect(() => {
    window.addEventListener("click", onClickCapture, true)
    return () => window.removeEventListener("click", onClickCapture, true)
  }, [onClickCapture])
  useSendLeftovers()
  // Leading a lesson ends with We met, and theirs is in here.
  useEffect(() => noteConsole(pathname), [pathname])

  const tellThemToStay = () =>
    toast.info("No signal", {
      description: `${atTheDoor ? "The door still works." : "You can stay on this page."} Other pages open when it's back.`,
    })
  // Android's Back is a way out too, and without signal there's no way in again.
  useBackToClose(useNoSignal() && atTheDoor, { canClose: true, onClose: tellThemToStay })
  // The bottom of the door is for Undo. Messages go to the top there.
  useCoversThePage(atTheDoor)

  /**
   * Without signal, going anywhere else swaps this page for the browser's own
   * "no internet" one, and there's no way back until the signal is.
   */
  async function stayWithoutSignal(event: React.MouseEvent) {
    // A link that opens a tab of its own leaves this one alone.
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]:not([download]):not([target]):not([href^='#'])")
    if (!noSignal() || link?.origin !== window.location.origin) return
    event.preventDefault()
    // At somebody's house, a leader opens the lesson that's on this phone.
    if (/^\/(study|bible)\//.test(link.pathname) && (await opensWithoutSignal(link.pathname + link.search))) return window.location.assign(link.href)
    // Connected, but the last request got no answer. It may be back by now, so ask before saying no.
    const answered = navigator.onLine && (await Promise.race([api("/api/admin/me").then(() => true, () => false), tooLong()]))
    if (answered) router.push(link.pathname + link.search)
    else tellThemToStay()
  }

  async function signOut() {
    if (leaving) return
    setLeaving(true)
    try {
      await api("/api/admin/logout", { method: "POST" })
      noteConsole(null)
      router.replace("/admin/login")
      router.refresh()
    } catch (error) {
      // Someone may be about to hand this phone back. Don't let them think it worked.
      toast.error("You're still signed in", { description: messageOf(error) })
      setLeaving(false)
    }
  }

  const sideLink = (item: Destination) => {
    const { href, label, icon: Icon } = item
    const here = isHere(item)
    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={here ? "page" : undefined}
          className={cn(
            "flex min-h-12 items-center gap-3 rounded-lg px-3.5 font-extrabold [@media(max-height:900px)]:min-h-10",
            here ? "bg-primary text-primary-foreground" : "text-on-ink hover:bg-ink-line hover:text-background",
          )}
        >
          <Icon className="size-5" strokeWidth={2.5} aria-hidden="true" />
          {label}
          {href === PRAYERS && <WaitingCount inSidebar />}
        </Link>
      </li>
    )
  }
  const quietAction =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3.5 text-[0.9375rem] font-bold text-on-ink hover:bg-ink-line hover:text-background [@media(max-height:900px)]:min-h-9"

  return (
    <div onClickCapture={(event) => void stayWithoutSignal(event)} className="min-h-dvh lg:pl-60 print:pl-0">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-3 focus:font-extrabold"
      >
        Skip to content
      </a>

      <aside className="on-ink fixed inset-y-0 left-0 hidden w-60 flex-col overflow-y-auto bg-foreground px-4 py-4 text-background lg:flex print:hidden">
        <Link href="/admin" className="mb-4 flex items-center gap-3 rounded-lg px-1">
          <Mark />
          <span className="font-extrabold leading-tight">
            CTJCC Marikina
            <span className="block text-[0.8125rem] font-semibold text-on-ink">{isAdmin ? "Admin" : "Core leader"}</span>
          </span>
        </Link>
        <nav aria-label="Leader console">
          <ul className="space-y-0.5">{MAIN.map(sideLink)}</ul>
          <ul className="mt-3 space-y-0.5 border-t-2 border-ink-line pt-3">{more.map(sideLink)}</ul>
        </nav>
        <div className="mt-auto pt-3">
          <div className="space-y-0.5 border-t-2 border-ink-line pt-3">
            <button type="button" onClick={() => setChangingPin(true)} className={quietAction}>
              <KeyRound className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
              {proof.hasPin ? "Change my PIN" : "Choose a PIN"}
            </button>
            <LookSheet className={quietAction}>
              <Palette className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
              Pick your look
            </LookSheet>
            <Link href="/" className={quietAction}>
              <SquareArrowOutUpRight className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
              Public site
            </Link>
            <button type="button" onClick={signOut} aria-busy={leaving} className={quietAction}>
              <LogOut className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
              {leaving ? "Signing out" : "Sign out"}
            </button>
          </div>
        </div>
      </aside>

      <main id="content" tabIndex={-1} className={cn("room-for-tabs outline-none", atTheDoor ? "pb-24 lg:pb-10" : "mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8 print:max-w-none print:p-0")}>
        {children}
      </main>

      {!atTheDoor && !typing && <WaitingLine />}
      <TalkHost />

      <nav
        aria-label="Leader console"
        className={cn(
          "scrolls-when-short safe-bottom fixed inset-x-0 bottom-0 z-40 border-t-2 border-edge bg-background lg:hidden print:hidden",
          typing && "hidden",
        )}
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MAIN.map((item) => {
            const here = isHere(item)
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={here ? "page" : undefined}
                  className={tab}
                >
                  <span className={cn("rounded-full px-3.5 py-0.5", here && "bg-primary text-primary-foreground")}>
                    <item.icon className="size-[22px]" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                  {item.label}
                </Link>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className={cn(tab, "w-full")}
            >
              <span className={cn("rounded-full px-3.5 py-0.5", more.some(isHere) && "bg-primary text-primary-foreground")}>
                <MoreHorizontal className="size-[22px]" strokeWidth={2.4} aria-hidden="true" />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More" description={email} size="sm">
        <ul className={sideBySide}>
          {more.map((item) => (
            <li key={item.href} className="grid">
              <Link
                href={item.href}
                onClick={() => setMoreOpen(false)}
                aria-current={isHere(item) ? "page" : undefined}
                className={cn(inMore, "min-h-14 font-extrabold", isHere(item) && "bg-primary text-primary-foreground hover:bg-primary")}
              >
                <item.icon className="size-6 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                {item.label}
                {item.href === PRAYERS && <WaitingCount />}
              </Link>
            </li>
          ))}
        </ul>
        <div className={cn(sideBySide, "mt-2 border-t-2 border-edge pt-2")}>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false)
              setChangingPin(true)
            }}
            className={inMore}
          >
            <KeyRound className="mx-0.5 size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            {proof.hasPin ? "Change my PIN" : "Choose a PIN"}
          </button>
          <Link href="/" className={inMore}>
            <SquareArrowOutUpRight className="mx-0.5 size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            Public site
          </Link>
          {/* On the left. The other corner is where the thumb still is after tapping More. */}
          <button type="button" onClick={signOut} aria-busy={leaving} className={inMore}>
            <LogOut className="mx-0.5 size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            {leaving ? "Signing out" : "Sign out"}
          </button>
          <LookSheet className={inMore}>
            <Palette className="mx-0.5 size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            Pick your look
          </LookSheet>
          <Link href="/install" className={inMore}>
            <Smartphone className="mx-0.5 size-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            Put CTJ on your phone
          </Link>
        </div>
      </Sheet>

      <ChangePinSheet open={changingPin} onClose={() => setChangingPin(false)} />
    </div>
  )
}

/** Up one level, to the list a page was opened from. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-[0.9375rem] font-bold text-muted-foreground hover:text-foreground print:hidden">
      <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
        <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </Link>
  )
}

/** The top of every console page: what it is, and its one main action. */
export function PageHeader({
  title,
  back,
  children,
}: {
  title: React.ReactNode
  /** Where Back goes, for pages opened from a list. */
  back?: { href: string; label: string }
  children?: React.ReactNode
}) {
  return (
    <header className="mb-5">
      {back && <BackLink {...back} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title-xl min-w-0">{title}</h1>
        {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
      </div>
    </header>
  )
}
