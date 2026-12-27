import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { chapterAt } from "@/app/bible/open-chapter"
import { BackLink } from "@/components/public/bible/back-link"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { OpensElsewhere } from "@/components/public/bible/opens-elsewhere"
import { PublicShell } from "@/components/public/shell"
import { borrow, lentHere } from "@/lib/bible/publishers"
import { formatRef, parseRef } from "@/lib/bible/refs"
import { FIRST, versionById, type LentVersion } from "@/lib/bible/versions"

interface Props {
  params: Promise<{ book: string; chapter: string }>
  /** The verses that a link marks: ?v=16-18. */
  searchParams: Promise<{ v?: string | string[] }>
}

/** A chapter in a Bible that belongs to a publisher: /bible/john/3/niv. Asked for each time, and never kept. */
export function publisherPage(id: LentVersion) {
  const { short, name } = versionById(id)

  async function generateMetadata({ params }: Props): Promise<Metadata> {
    const at = chapterAt(await params)
    // Search engines would keep a copy, and go on to the next chapter, all through the Bible, with the church's key.
    return { title: at ? `${formatRef(at.here)} (${short})` : name, robots: { index: false, follow: false } }
  }

  async function Page({ params, searchParams }: Props) {
    const at = chapterAt(await params)
    if (!at) notFound()
    const lent = await borrow(id, at.book, at.here.chapter)
    if (lent) {
      const { text, rights, site, notInTheOldest } = lent
      return (
        <ChapterPage
          here={at.here}
          text={text}
          version={id}
          notInTheOldest={notInTheOldest}
          lent={await lentHere()}
          rights={
            <>
              {rights}{" "}
              <a href={site.href} target="_blank" rel="noopener noreferrer" className="link">
                {site.name}
              </a>
            </>
          }
        />
      )
    }
    const [marked] = String((await searchParams).v ?? "").split(",")
    return (
      <PublicShell tab="bible" back={<BackLink href="/bible">Bible</BackLink>}>
        <OpensElsewhere as="h1" refs={[parseRef(`${formatRef(at.here)}:${marked}`) ?? at.here]} id={id} instead={FIRST} />
      </PublicShell>
    )
  }

  return { Page, generateMetadata }
}
