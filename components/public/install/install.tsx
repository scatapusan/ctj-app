"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useSyncExternalStore } from "react"
import { Chevron } from "@/components/public/check-in/event-row"
import { HomeScreen } from "@/components/public/install/home-screen"
import { useInstall } from "@/components/public/install/prompt"
import { isApple, isInstalled, whichPhone, type Phone } from "@/components/public/install/this-phone"
import { waysFor, type Way } from "@/components/public/install/ways"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Skeleton } from "@/components/ui/skeleton"
import { copyText } from "@/lib/share"
import { toast } from "@/lib/toast"

// A phone doesn't need these to get the app, so only a laptop fetches them, or somebody who wants the poster.
const BigCode = dynamic(() => import("@/components/public/install/for-the-wall").then((file) => file.BigCode), {
  loading: () => <Skeleton className="aspect-square rounded-2xl" />,
})
const WallPoster = dynamic(() => import("@/components/public/install/for-the-wall").then((file) => file.WallPoster), {
  loading: () => <Skeleton className="aspect-[210/297] max-w-[30rem] rounded-lg" />,
})

const never = () => () => {}

/**
 * How to put the app on the phone in someone's hand. The server guesses which one
 * it is from what the browser says, and the phone itself knows a little more.
 */
export function InstallPage({ link, guess }: { link: string; guess: Phone }) {
  const phone = useSyncExternalStore(
    never,
    () => whichPhone(navigator.userAgent, navigator.maxTouchPoints),
    () => guess,
  )
  const installed = useSyncExternalStore(never, isInstalled, () => false)
  const { ask, done } = useInstall()
  const ways = waysFor(link.replace(/^https?:\/\//, ""))
  /** Another phone, or the poster, that they wanted to see. In the address, so that Back comes back here. */
  const wanted = useSearchParams().get("phone")
  const other = wanted === "laptop" || (wanted !== null && Object.hasOwn(ways, wanted)) ? (wanted as Phone) : null
  const shown = other ?? phone

  const heading = useRef<HTMLHeadingElement>(null)
  const before = useRef(other)
  useEffect(() => {
    if (before.current === other) return
    before.current = other
    window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [other])

  let page: React.ReactNode
  if (other === "laptop") {
    page = (
      <>
        <Title ref={heading}>A poster for the wall</Title>
        <WallPoster link={link} />
      </>
    )
  } else if (other) {
    page = (
      <>
        <Title ref={heading}>{ways[other].name}</Title>
        <Steps way={ways[other]} apple={isApple(other)} link={link} />
      </>
    )
  } else if (installed) {
    page = (
      <>
        <HomeScreen there />
        <div>
          <Title>You&apos;re in the app</Title>
          <p className="mt-2 text-[1.0625rem]">
            To read without signal, open the{" "}
            <Link href="/bible" className="link">
              Bible
            </Link>{" "}
            and tap Keep it. And if someone beside you wants the app too, show them how.
          </p>
        </div>
      </>
    )
  } else if (done) {
    page = (
      <>
        <HomeScreen there />
        <div>
          <Title>It&apos;s on its way</Title>
          <p role="status" className="mt-2 text-[1.0625rem]">
            Give it a minute, then look for the yellow CTJ on your home screen. From now on, open it there.
          </p>
        </div>
      </>
    )
  } else if (phone === "laptop") {
    page = (
      <>
        <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:gap-12 print:hidden">
          <div>
            <Title>Put CTJ on your phone</Title>
            <p className="mt-3 text-xl">Point your phone&apos;s camera at this code. It opens there, and shows you how.</p>
            <p className="mt-3 text-[1.0625rem] text-muted-foreground [overflow-wrap:anywhere]">Or go to {link.replace(/^https?:\/\//, "")} on your phone.</p>
            {ask && (
              <Button variant="outline" className="mt-6" onClick={() => void ask()}>
                Put it on this computer too
              </Button>
            )}
          </div>
          <BigCode link={link} />
        </div>
        <h2 className="title-lg pt-6 print:hidden">For the wall at church</h2>
        <WallPoster link={link} />
      </>
    )
  } else {
    page = (
      <>
        {ask && <HomeScreen there={false} />}
        <div>
          <Title ref={heading}>Put CTJ on your phone</Title>
          <p className="mt-2 text-[1.0625rem]">It opens with one tap, like your other apps. It&apos;s free, and there&apos;s no app store.</p>
        </div>
        {ask ? (
          <Button size="xl" className="w-full" onClick={() => void ask()}>
            Add it to my phone
          </Button>
        ) : (
          <Steps way={ways[phone]} apple={isApple(phone)} link={link} />
        )}
      </>
    )
  }

  return (
    <div className="space-y-6 print:space-y-0">
      {page}
      <Disclosure
        key={shown}
        title={installed ? "Show someone else how" : "Not your phone? See the others."}
        className="!mt-10 border-t-2 border-foreground pt-2 print:hidden"
      >
        <ul className="panel divide-y-2 divide-muted overflow-hidden">
          {[...(Object.keys(ways) as (keyof typeof ways)[]), "laptop" as const]
            .filter((one) => one !== shown)
            .map((one) => (
              <li key={one}>
                <button
                  type="button"
                  onClick={() => window.history.pushState(null, "", `?phone=${one}`)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left font-extrabold leading-snug -outline-offset-4 hover:bg-secondary active:bg-secondary"
                >
                  {one === "laptop" ? "A poster for the wall" : ways[one].name}
                  <Chevron />
                </button>
              </li>
            ))}
        </ul>
      </Disclosure>
    </div>
  )
}

function Title({ ref, children }: { ref?: React.Ref<HTMLHeadingElement>; children: React.ReactNode }) {
  return (
    <h1 ref={ref} tabIndex={-1} className="title-xl outline-none lg:text-[2.75rem] print:hidden">
      {children}
    </h1>
  )
}

function Steps({ way, apple, link }: { way: Way; apple: boolean; link: string }) {
  const browser = apple ? "Safari" : "Chrome"
  async function copy() {
    if (await copyText(link)) toast.success("Address copied", { description: `Paste it in ${browser}.` })
    else toast.error("Couldn't copy it", { description: `Open ${browser} and type it there: ${link}` })
  }
  return (
    <div className="max-w-md space-y-4 print:hidden">
      <ol className="space-y-4">
        {way.steps.map(({ picture, words, or }, i) => (
          // The picture stays as it is for someone with very big letters: they need the room for the words.
          <li key={i} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)] items-center gap-4">
            <div className="relative">
              {picture}
              {way.steps.length > 1 && (
                <span aria-hidden="true" className="absolute -left-2 -top-2 grid size-8 place-items-center rounded-full border-2 border-foreground bg-background text-lg font-black">
                  {i + 1}
                </span>
              )}
            </div>
            <div className="break-words">
              <p className="text-[1.1875rem] font-semibold leading-snug">{words}</p>
              {or && <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted-foreground">{or}</p>}
            </div>
          </li>
        ))}
      </ol>
      {way.elsewhere ? (
        <div className="rounded-2xl bg-secondary px-4 py-4">
          <p>
            {way.elsewhere === "opens there" && `This page opens again in ${browser}, and shows you the rest. Can't find it? `}
            Copy the address, and paste it in {browser}.{way.elsewhere === "copy the address" && " This page shows you the rest there."}
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={copy}>
            Copy the address
          </Button>
        </div>
      ) : (
        <p className="rounded-2xl bg-secondary px-4 py-4">
          Then open it from your home screen.{" "}
          {apple
            ? "It doesn't know you there yet. Leaders sign in once more, and at your next check-in you type your email again."
            : "It still knows you there, so nobody has to sign in again."}
        </p>
      )}
    </div>
  )
}
