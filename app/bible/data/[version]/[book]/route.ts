import { BOOKS, bookBySlug } from "@/lib/bible/books"
import { FILES } from "@/lib/bible/chapter"
import { openBook } from "@/lib/bible/text"
import { OURS } from "@/lib/bible/versions"

/**
 * One book of the Bible, for phones that keep the whole of it (see
 * components/public/offline/whole-bible.ts). Made once, when the app is built.
 */
export const dynamic = "force-static"
export const dynamicParams = false
export const generateStaticParams = () => OURS.flatMap(({ id }) => BOOKS.map(({ slug }) => ({ version: FILES[id], book: slug })))

export async function GET(_request: Request, { params }: { params: Promise<{ version: string; book: string }> }) {
  const { version, book } = await params
  return Response.json(await openBook(bookBySlug(book)!, OURS.find(({ id }) => FILES[id] === version)!.id))
}
