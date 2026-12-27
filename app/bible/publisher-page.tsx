import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { chapterAt } from "@/app/bible/open-chapter"
import { BackLink } from "@/components/public/bible/back-link"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { borrow, lentHere } from "@/lib/bible/publishers"
import { formatRef, refHref } from "@/lib/bible/refs"
import { FIRST, onYouVersion, versionById, type LentVersion } from "@/lib/bible/versions"

interface Props {
  params: Promise<{ book: string; chapter: string }>
}

/** A chapter in a Bible that belongs to a publisher: /bible/john/3/niv. Asked for each time, and never kept. */
export function publisherPage(id: LentVersion) {
  const { short, name } = versionById(id)

  async function generateMetadata({ params }: Props): Promise<Metadata> {
    const at = chapterAt(await params)
    // Search engines would keep a copy.
    return { title: at ? `${formatRef(at.here)} (${short})` : name, robots: { index: false } }
  }

  async function Page({ params }: Props) {
    const at = chapterAt(await params)
    if (!at) notFound()
    const lent = await borrow(id, at.book, at.here.chapter)
    if (lent) {
      const { text, rights, site } = lent
      return (
        <ChapterPage
          here={at.here}
          text={text}
          version={id}
          lent={lentHere()}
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
    return (
      <PublicShell tab="bible" back={<BackLink href="/bible">Bible</BackLink>}>
        <h1 className="title-xl">
          {formatRef(at.here)} in the {short}
        </h1>
        <p className="mt-3 text-[1.0625rem]">The {name} belongs to its publisher, so we can&apos;t show it here right now. It opens on YouVersion.</p>
        <div className="mt-6 grid gap-3">
          <Button size="lg" asChild>
            <a href={onYouVersion(at.here, id)} target="_blank" rel="noopener noreferrer">
              Open the {short}
            </a>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href={refHref(at.here)} prefetch={false}>
              Read it here in the {versionById(FIRST).short}
            </Link>
          </Button>
        </div>
      </PublicShell>
    )
  }

  return { Page, generateMetadata }
}
