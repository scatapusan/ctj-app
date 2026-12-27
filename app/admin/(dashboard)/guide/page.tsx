import type { Metadata } from "next"
import { OpenByLink } from "@/components/admin/open-by-link"
import { OpenOnPaper } from "@/components/admin/open-on-paper"
import { PageHeader } from "@/components/admin/shell"
import { Blocks } from "@/components/guide/blocks"
import { Disclosure } from "@/components/ui/disclosure"
import { readGuide } from "@/lib/guide"

export const metadata: Metadata = { title: "The leaders' guide" }

/** docs/leaders-guide.md, on the phone of whoever needs it at the door. */
export default async function GuidePage() {
  const { title, intro, sections } = await readGuide()
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={title} />
      <OpenByLink />
      <OpenOnPaper />
      <Blocks blocks={intro} />
      <div className="mt-6 divide-y-2 divide-foreground border-y-2 border-foreground">
        {sections.map((section) => (
          <Disclosure key={section.id} id={section.id} title={section.title} className="py-2">
            <div className="pb-4">
              <Blocks blocks={section.blocks} />
            </div>
          </Disclosure>
        ))}
      </div>
    </div>
  )
}
