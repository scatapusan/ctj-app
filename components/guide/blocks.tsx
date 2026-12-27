import type { Block, Words } from "@/lib/guide"

/** The words of a guide, as lib/guide.ts read them. */
export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-3 text-[1.0625rem] leading-relaxed print:space-y-2 print:text-[10pt] print:leading-[1.45]">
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
        if (block.kind === "table") return <Table key={i} {...block} />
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

/** Each row as a block of its own, with the first of it on top: three columns are too narrow to read on a phone. */
function Table({ head, rows }: Extract<Block, { kind: "table" }>) {
  return (
    <ul className="divide-y-2 divide-border border-y-2 border-border">
      {rows.map(([first, ...others], i) => (
        <li key={i} className="break-inside-avoid space-y-1 py-3">
          <p className="font-extrabold">
            <Say words={first} />
          </p>
          {others.map((words, n) => (
            <p key={n}>
              <span className="font-bold text-muted-foreground">
                <Say words={head[n + 1]} />:{" "}
              </span>
              <Say words={words} />
            </p>
          ))}
        </li>
      ))}
    </ul>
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
