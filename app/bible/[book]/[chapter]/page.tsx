import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { bookBySlug } from "@/lib/bible/books"
import { formatRef, wholeChapter } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { linkPreview } from "@/lib/link-preview"

interface Props {
  params: Promise<{ book: string; chapter: string }>
}

// The words never change, so each chapter is made the first time someone opens it, and kept.
export const revalidate = false
export const generateStaticParams = () => []

async function find(params: Props["params"]) {
  const { book: slug, chapter } = await params
  const book = bookBySlug(slug)
  if (!book || !/^[1-9]\d{0,2}$/.test(chapter)) return null
  const text = await readChapter(book, Number(chapter))
  return text && { here: wholeChapter(book, text.number), text }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params)
  if (!found) return {}
  const words = found.text.verses.slice(0, 3).map((verse) => verse.text).join(" ")
  return linkPreview(formatRef(found.here), words.length > 160 ? `${words.slice(0, words.lastIndexOf(" ", 160))}…` : words)
}

export default async function Page({ params }: Props) {
  const found = await find(params)
  if (!found) notFound()
  return <ChapterPage {...found} />
}
