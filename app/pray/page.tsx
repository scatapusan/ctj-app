import type { Metadata } from "next"
import { Suspense } from "react"
import { Passage } from "@/components/public/bible/passage"
import { HelpRow } from "@/components/public/pray/help-row"
import { Pray } from "@/components/public/pray/pray"
import { PublicShell } from "@/components/public/shell"
import { asQuote } from "@/lib/bible/quote"
import { formatRef, parseRef } from "@/lib/bible/refs"
import { readPassage, type ChapterText } from "@/lib/bible/text"
import type { Verse, WallResponse } from "@/lib/prayer-types"
import { loadPrayers, logProblem, wallOf } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"

const description = "Ask for prayer, thank God, or pray for each other. Without names."
export const metadata: Metadata = {
  title: "Pray",
  description,
  openGraph: {
    type: "website",
    siteName: "CTJCC Marikina",
    locale: "en_PH",
    title: "Let's pray for each other",
    description,
    images: [{ url: "/og?pray", width: 1200, height: 630, alt: "Let's pray for each other" }],
  },
  // What people wrote here is for the people here.
  robots: { index: false, follow: false },
}
export const dynamic = "force-dynamic"

/** Null when we couldn't look. */
async function theWall(): Promise<WallResponse | null> {
  try {
    const { enabled, today, prayers } = await loadPrayers(createRouteHandlerClient())
    return { enabled, today, prayers: wallOf(prayers, today) }
  } catch (error) {
    logProblem("load the wall", error)
    return null
  }
}

async function verse(text: string): Promise<Verse> {
  const ref = parseRef(text)!
  return { words: asQuote((await readPassage(ref))!), reference: formatRef(ref) }
}

export default async function PrayPage() {
  const wall = await theWall()
  if (wall && !wall.enabled) return <NotYet psalm={(await readPassage(parseRef("Psalm 121")!))!} />
  return (
    <Suspense>
      <Pray first={wall} verses={{ toBegin: await verse("1 Peter 5:7"), toEnd: await verse("Galatians 6:2") }} />
    </Suspense>
  )
}

/** Until the database can keep a prayer, there's one that's three thousand years old. */
function NotYet({ psalm }: { psalm: ChapterText[] }) {
  return (
    <PublicShell tab="pray">
      <h1 className="title-xl">Soon we can pray for each other here</h1>
      <p className="mt-2 text-[1.0625rem]">
        You&apos;ll be able to ask for prayer without saying who you are. We&apos;re still setting it up. Until then, here&apos;s a psalm to pray.
      </p>
      <h2 className="title-lg mb-3 mt-8">Psalm 121</h2>
      <Passage parts={psalm} />
      <div className="mt-8">
        <HelpRow />
      </div>
    </PublicShell>
  )
}
