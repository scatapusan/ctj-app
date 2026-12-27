"use client"

import Link, { useLinkStatus } from "next/link"
import { useEffect, useState } from "react"
import { BookOpen, House, MessagesSquare, UserRound } from "lucide-react"
import { PrayingHands } from "@/components/brand/praying-hands"
import { useKeyboardUp } from "@/lib/use-keyboard-up"
import { cn } from "@/lib/utils"

export type PublicTab = "home" | "study" | "bible" | "pray" | "me"

const TABS: { key: PublicTab; href: string; label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }[] = [
  { key: "home", href: "/", label: "Home", icon: House },
  { key: "study", href: "/study", label: "Study", icon: MessagesSquare },
  { key: "bible", href: "/bible", label: "Bible", icon: BookOpen },
  { key: "pray", href: "/pray", label: "Pray", icon: PrayingHands },
  { key: "me", href: "/me", label: "My page", icon: UserRound },
]

/**
 * The way around, on the pages people wander through. Never while checking in or
 * signing up: there, the only thing to press is the next step.
 *
 * Nothing is fetched ahead. On the night, a hall full of phones opens the front
 * page at once, and the signal is for checking in.
 */
export function PublicTabs({ current }: { current: PublicTab }) {
  const typing = useKeyboardUp()
  /** The one that was tapped, while its page is on its way. On weak signal that takes a while, and a bar that does nothing gets tapped again. */
  const [going, setGoing] = useState<PublicTab | null>(null)
  return (
    <nav
      aria-label="Main"
      className={cn(
        "scrolls-when-short safe-bottom fixed inset-x-0 bottom-0 z-40 border-t-2 border-edge bg-background lg:hidden print:hidden",
        typing && "hidden",
      )}
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ key, href, label, icon: Icon }) => (
          <li key={key}>
            <Link
              href={href}
              prefetch={false}
              aria-current={key === current ? "page" : undefined}
              // As big as five of them can get side by side. Whoever has very big letters still sees which is which.
              className="flex min-h-[60px] flex-col items-center justify-center gap-1 text-[min(0.75rem,15px)] font-extrabold leading-[1.35]"
            >
              <OnItsWay is={(yes) => setGoing((now) => (yes ? key : now === key ? null : now))} />
              <span className={cn("rounded-full px-[14px] py-0.5", key === (going ?? current) && "bg-primary text-primary-foreground", key === going && "animate-pulse")}>
                <Icon className="size-[22px]" strokeWidth={2.4} aria-hidden="true" />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Goes inside a link, and says when the page it's for is on its way. */
function OnItsWay({ is }: { is: (yes: boolean) => void }) {
  const { pending } = useLinkStatus()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => is(pending), [pending])
  return null
}

/** The same places, along the top on a laptop. */
export function PublicLinks({ current }: { current: PublicTab }) {
  return (
    <nav aria-label="Main" className="hidden lg:block print:hidden">
      <ul className="flex gap-1">
        {TABS.map(({ key, href, label }) => (
          <li key={key}>
            <Link
              href={href}
              prefetch={false}
              aria-current={key === current ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full px-4 font-extrabold", key === current ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
