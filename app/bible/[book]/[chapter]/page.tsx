import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { chapterPreview, openOurs } from "@/app/bible/open-chapter"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { lentHere } from "@/lib/bible/publishers"

interface Props {
  params: Promise<{ book: string; chapter: string }>
}

// The words never change, so each chapter is made the first time someone opens it, and kept.
export const revalidate = false
export const generateStaticParams = () => []

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await openOurs(await params)
  return found ? chapterPreview(found) : {}
}

export default async function Page({ params }: Props) {
  const found = await openOurs(await params)
  if (!found) notFound()
  return <ChapterPage {...found} lent={await lentHere()} />
}
