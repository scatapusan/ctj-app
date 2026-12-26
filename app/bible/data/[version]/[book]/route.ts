import { BOOKS, bookBySlug } from "@/lib/bible/books"
import { BIBLE_VERSION } from "@/lib/bible/chapter"
import { openBook } from "@/lib/bible/text"

/**
 * One book of the Bible, for phones that keep the whole of it (see
 * components/public/offline/whole-bible.ts). Made once, when the app is built.
 */
export const dynamic = "force-static"
export const dynamicParams = false
export const generateStaticParams = () => BOOKS.map(({ slug }) => ({ version: BIBLE_VERSION, book: slug }))

export async function GET(_request: Request, { params }: { params: Promise<{ version: string; book: string }> }) {
  return Response.json(await openBook(bookBySlug((await params).book)!))
}
