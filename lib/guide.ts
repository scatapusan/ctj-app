import { readFile } from "node:fs/promises"
import { join } from "node:path"

/**
 * docs/leaders-guide.md and docs/for-the-pastor.md, for the pages in the app. One
 * text, so the app and the file can't say different things.
 *
 * It knows only what those use: headings, paragraphs, lists, tables, **bold** and
 * links. Anything else would come out as it was typed, and a test looks for that.
 */

export type Words = (string | { bold: string } | { href: string; text: string })[]

export type Block =
  | { kind: "heading"; id: string; text: string }
  | { kind: "words"; words: Words }
  | { kind: "list"; ordered: boolean; items: Words[] }
  | { kind: "table"; head: Words[]; rows: Words[][] }

export interface Section {
  /** As in a link to it: 'leading-a-lesson-for-the-first-time'. A smaller heading has one too. */
  id: string
  title: string
  blocks: Block[]
}

export interface Guide {
  title: string
  /** What comes before the first section, without the list of sections. */
  intro: Block[]
  sections: Section[]
}

const idOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .replace(/ /g, "-")

const toWords = (text: string): Words =>
  text
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/)
    .filter(Boolean)
    .map((part) => {
      const bold = part.match(/^\*\*(.+)\*\*$/)
      if (bold) return { bold: bold[1] }
      const link = part.match(/^\[(.+)\]\((.+)\)$/)
      return link ? { text: link[1], href: link[2] } : part
    })

const ITEM = /^(?:-|(\d+)\.) (.*)$/

function toBlock(lines: string[]): Block {
  const heading = lines[0].match(/^### (.*)$/)
  if (heading) return { kind: "heading", id: idOf(heading[1]), text: heading[1] }
  if (lines[0].startsWith("|")) {
    const [head, , ...rows] = lines.map((line) => line.split("|").slice(1, -1).map((cell) => toWords(cell.trim())))
    return { kind: "table", head, rows }
  }
  const first = lines[0].match(ITEM)
  if (!first) return { kind: "words", words: toWords(lines.join(" ")) }
  return { kind: "list", ordered: first[1] !== undefined, items: lines.map((line) => toWords(line.match(ITEM)?.[2] ?? line)) }
}

export function parseGuide(text: string): Guide {
  const [top, ...rest] = text.trim().split(/^## /m)
  const blocks = (part: string) => part.split(/\n{2,}/).flatMap((block) => (block.trim() ? [toBlock(block.trim().split("\n"))] : []))
  const [title, ...intro] = top.trim().split("\n")
  return {
    title: title.replace(/^# /, ""),
    // The page has the sections themselves to tap.
    intro: blocks(intro.join("\n")).filter((block) => block.kind !== "list"),
    sections: rest.map((part) => {
      const [name, ...lines] = part.split("\n")
      return { id: idOf(name.trim()), title: name.trim(), blocks: blocks(lines.join("\n")) }
    }),
  }
}

const read = async (file: string): Promise<Guide> => parseGuide(await readFile(join(process.cwd(), "docs", file), "utf8"))
export const readGuide = () => read("leaders-guide.md")
export const readForThePastor = () => read("for-the-pastor.md")

/** What somebody needs who disciples someone or leads a Lifeline, also without the leaders' pages. */
const FOR_ANYONE_WHO_LEADS = ["meeting-with-one-person", "leading-a-lesson-for-the-first-time", "if-someone-tells-you-something-serious"]
export const readForWhoeverLeads = async (): Promise<Section[]> => {
  const { sections } = await readGuide()
  return FOR_ANYONE_WHO_LEADS.map((id) => sections.find((section) => section.id === id)!)
}
