"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useMyBibleToKeep } from "@/components/public/bible/my-bible"
import { isApple, isInstalled, whichPhone } from "@/components/public/install/this-phone"
import { keepWholeBible, removeWholeBible, useWholeBible, type WholeBible } from "@/components/public/offline/whole-bible"
import { canKeep } from "@/components/public/offline/worker"
import { Button } from "@/components/ui/button"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { BOOKS } from "@/lib/bible/books"
import { FIRST, versionById } from "@/lib/bible/versions"

const ALL = BOOKS.length

/** `inSafari`: an iPhone's browser throws everything away for a site nobody opened for a week. It doesn't do that to an app. */
function words({ books, coming, stopped }: WholeBible, inSafari: boolean): string {
  if (coming) return `${books ?? 0} of ${ALL} books`
  if (stopped === "no room") return "There's no room on this phone. Delete a few photos or videos, then try again."
  if (!books && stopped) return "It couldn't start. Check your signal."
  if (!books) return inSafari ? "About 1.3 MB. Safari forgets it after a week away, the app doesn't." : "About 1.3 MB, once. Then it opens without data."
  if (books < ALL) return `${books} of ${ALL} books. The rest waits for signal.`
  return inSafari ? "It opens without data. Safari forgets it after a week away." : "It opens without signal or data."
}

/** On the Bible's own page, for the one this phone reads in, or the first one when that's a publisher's: every chapter, for the jeepney, the retreat house and the end of the month. The same height whatever it says. */
export function WholeBibleCard() {
  const [can, setCan] = useState<Awaited<ReturnType<typeof canKeep>>>("yes")
  const [inSafari, setInSafari] = useState(false)
  useEffect(() => {
    setInSafari(isApple(whichPhone(navigator.userAgent, navigator.maxTouchPoints)) && !isInstalled())
    void canKeep().then(setCan)
  }, [])
  const [asked, setAsked] = useState(false)
  const version = useMyBibleToKeep()
  /** "The whole Bible", or "the whole KJV" for whoever reads in another one. */
  const it = version === FIRST ? "Bible" : versionById(version).short
  const now = useWholeBible(version)
  const { confirm, confirmDialog } = useConfirm()
  const { books, coming, stopped } = now
  const whole = books === ALL && !coming
  const some = Boolean(books) && !whole

  async function remove() {
    const yes = await confirm(
      whole
        ? {
            title: `Remove the ${it} from this phone?`,
            body: "You can still read it here when you have signal. To keep it again, your phone gets all of it again.",
            confirmLabel: "Remove it",
          }
        : {
            title: "Stop, and remove what's here?",
            body: `${books === 1 ? "The book that's" : `The ${books} books that are`} on this phone already ${books === 1 ? "goes" : "go"} away too.`,
            confirmLabel: "Stop and remove",
            cancelLabel: "Go on",
          },
    )
    if (yes) await removeWholeBible(version)
  }
  function start() {
    setAsked(true)
    void keepWholeBible(version)
  }

  // In the app there's nothing to put on the phone first, so there's nothing to say.
  if (can === "off" || (can === "no" && isInstalled())) return null
  return (
    // The second tap of a quick two would land on Cancel, which takes the place of Keep it.
    <section aria-labelledby="whole-bible" className={`rounded-xl border-2 border-edge px-4 pb-3.5 pt-3 ${whole ? "bg-card" : "border-dashed"}`}>
      <SteadyTaps>
        <h2 id="whole-bible" className="title-md">
          {whole ? `The whole ${it} is on this phone` : `Keep the whole ${it} on this phone`}
        </h2>
        <div className="mt-1 flex min-h-11 items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] leading-snug text-muted-foreground">{can === "yes" ? words(now, inSafari) : "This browser can't. Put CTJ on your phone first."}</p>
            {coming && <Cord part={(books ?? 0) / ALL} />}
            {/* Not every single book. */}
            <p role="status" className="sr-only">
              {coming ? "The books are coming." : asked ? words(now, inSafari) : ""}
            </p>
          </div>
          {can === "no" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/install">Show me</Link>
            </Button>
          ) : (whole || some || coming) && stopped !== "no room" ? (
            <Button variant="outline" size="sm" onClick={books ? remove : () => removeWholeBible(version)}>
              {whole ? "Remove" : "Cancel"}
            </Button>
          ) : (
            <div className="flex shrink-0 flex-col items-end">
              <Button size="sm" onClick={start}>
                {stopped ? "Try again" : "Keep it"}
              </Button>
              {some && (
                <Button variant="link" size="sm" className="px-0 text-muted-foreground" onClick={remove}>
                  Remove
                </Button>
              )}
            </div>
          )}
        </div>
        {confirmDialog}
      </SteadyTaps>
    </section>
  )
}

/** How far it is, as a lace being pulled through. The words above say the same. */
function Cord({ part }: { part: number }) {
  return (
    <svg viewBox="0 0 200 12" className="mt-1.5 block w-full" aria-hidden="true">
      <path d="M5 6H195" stroke="hsl(var(--border))" strokeWidth={2} strokeDasharray="1 7" strokeLinecap="round" />
      <path d={`M5 6H${5 + 190 * part}`} stroke="hsl(var(--foreground))" strokeWidth={9} className="ya:hidden" strokeLinecap="round" />
      <path d={`M5 6H${5 + 190 * part}`} stroke="hsl(var(--cord))" strokeWidth={5} strokeLinecap="round" />
    </svg>
  )
}
