import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { chapterPreview, openOurs } from "@/app/bible/open-chapter"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { lentHere } from "@/lib/bible/publishers"
import { FIRST, isOurs } from "@/lib/bible/versions"

/** The same chapter in another one of our Bibles: /bible/john/3/kjv. A publisher's has a page of its own beside this one: they can't be kept. */
interface Props {
  params: Promise<{ book: string; chapter: string; version: string }>
}

export const revalidate = false
export const generateStaticParams = () => []

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { version, ...address } = await params
  const found = isOurs(version) ? await openOurs(address, version) : null
  return found && isOurs(version) ? chapterPreview(found, version) : {}
}

export default async function Page({ params }: Props) {
  const { version, ...address } = await params
  if (version === FIRST) permanentRedirect(`/bible/${address.book}/${address.chapter}`)
  const found = isOurs(version) ? await openOurs(address, version) : null
  if (!found || !isOurs(version)) notFound()
  return <ChapterPage {...found} version={version} lent={await lentHere()} />
}
