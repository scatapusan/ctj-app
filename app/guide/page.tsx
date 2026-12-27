import type { Metadata } from "next"
import { OpenByLink } from "@/components/admin/open-by-link"
import { OpenOnPaper } from "@/components/admin/open-on-paper"
import { Blocks } from "@/components/guide/blocks"
import { PublicShell } from "@/components/public/shell"
import { Disclosure } from "@/components/ui/disclosure"
import { readForWhoeverLeads } from "@/lib/guide"

export const metadata: Metadata = {
  title: "Walking with someone",
  description: "How to meet with one person, how to lead a lesson, and what to do when someone tells you something serious.",
}

/**
 * The parts of the leaders' guide for whoever disciples someone or leads a
 * Lifeline. Most of them have no leader sign-in, and they're the ones who hear it
 * first when something is wrong. There's nothing in it that not everyone may read.
 */
export default async function WalkingWithSomeonePage() {
  const sections = await readForWhoeverLeads()
  return (
    <PublicShell tab="me">
      <h1 className="title-xl">Walking with someone</h1>
      <p className="mt-2 text-[1.0625rem] text-muted-foreground">For whoever disciples someone, or leads a Lifeline. Read the last part before you need it.</p>
      <OpenByLink />
      <OpenOnPaper />
      <div className="mt-6 divide-y-2 divide-foreground border-y-2 border-foreground">
        {sections.map((section) => (
          <Disclosure key={section.id} id={section.id} title={section.title} className="py-2">
            <div className="pb-4">
              <Blocks blocks={section.blocks} />
            </div>
          </Disclosure>
        ))}
      </div>
    </PublicShell>
  )
}
