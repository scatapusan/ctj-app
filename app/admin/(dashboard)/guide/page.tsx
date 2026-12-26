import type { Metadata } from "next"
import { OpenByLink } from "@/components/admin/open-by-link"
import { OpenOnPaper } from "@/components/admin/open-on-paper"
import { PageHeader } from "@/components/admin/shell"
import { Disclosure } from "@/components/ui/disclosure"
import { type Block, readGuide, type Words } from "@/lib/guide"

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

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-3 text-[1.0625rem] leading-relaxed">
      {blocks.map((block, i) => {
        if (block.kind === "heading")
          return (
            <h3 key={i} id={block.id} className="title-md pt-4 print:break-after-avoid">
              {block.text}
            </h3>
          )
        if (block.kind === "words")
          return (
            <p key={i}>
              <Say words={block.words} />
            </p>
          )
        const List = block.ordered ? "ol" : "ul"
        return (
          <List key={i} className={block.ordered ? "list-decimal space-y-2 pl-6" : "list-disc space-y-2 pl-5"}>
            {block.items.map((words, n) => (
              <li key={n}>
                <Say words={words} />
              </li>
            ))}
          </List>
        )
      })}
    </div>
  )
}

/** A number by itself in bold is one to call. */
const isNumber = (text: string) => /^[\d ]+$/.test(text)

function Say({ words }: { words: Words }) {
  return words.map((part, i) => {
    if (typeof part === "string") return part
    if ("href" in part)
      return (
        <a key={i} href={part.href} className="link">
          {part.text}
        </a>
      )
    if (isNumber(part.bold))
      return (
        <a key={i} href={`tel:${part.bold.replace(/ /g, "")}`} className="link -my-2 inline-block py-2 font-extrabold tabular-nums">
          {part.bold}
        </a>
      )
    return (
      <strong key={i} className="font-extrabold">
        {part.bold}
      </strong>
    )
  })
}
