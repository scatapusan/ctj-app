"use client"

import Link from "next/link"
import { createContext, useContext } from "react"
import { WhichBible } from "@/components/public/bible/which-bible"
import { Button } from "@/components/ui/button"
import { keep, useKept } from "@/lib/bible/on-this-phone"
import { parseRef, refHref, type Ref } from "@/lib/bible/refs"
import { FIRST, inVersion, isOurs, onYouVersion, versionById, VERSIONS, type OurVersion, type PublishedVersion, type VersionId } from "@/lib/bible/versions"

/** 'Psalms KJV': whatever that finds opens in the one they named, this once. */
const Named = createContext<VersionId | null>(null)
export const InTheNamedOne = ({ id, children }: { id: VersionId | null; children: React.ReactNode }) => <Named value={id}>{children}</Named>
export const useNamedBible = () => useContext(Named)

/** The Bible this phone reads in: the one chosen last. The first one until the page is awake. */
export function useMyBible(): VersionId {
  const kept = useKept("ctj-bible-in")
  return useContext(Named) ?? VERSIONS.find(({ id }) => id === kept)?.id ?? FIRST
}

/** The one of ours that this phone could keep. For whoever reads in a publisher's, that's the first one. */
export function useMyBibleToKeep(): OurVersion {
  const mine = useMyBible()
  return isOurs(mine) ? mine : FIRST
}

/** Where this phone was reading, or else a good place to begin. */
function useMyPlace(): Ref {
  return parseRef(useKept("ctj-bible") ?? "") ?? parseRef("John 1")!
}

/** A link to a chapter, in the Bible this phone reads in. */
export function ChapterLink({ href, ...link }: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={inVersion(href, useMyBible())} prefetch={false} {...link} />
}

/** To read in another one from now on. When the publisher's doesn't open, every next chapter would end on that same page. */
export function InThisOne({ id, ...link }: Omit<React.ComponentProps<typeof Link>, "onClick"> & { id: VersionId }) {
  // Last, because a Button that's really a link hands its own down, also when it has none.
  return <Link prefetch={false} {...link} onClick={() => keep("ctj-bible-in", id)} />
}

/** On the page with all the books: which one they open in, and the way to another. */
export function MyBible({ lent }: { lent: PublishedVersion[] }) {
  const place = useMyPlace()
  return <WhichBible here={place} onThePage={false} version={useMyBible()} lent={lent} />
}

/** Somebody typed only the name of a Bible, so they'd like to read in that one. */
export function ThisBible({ id, opensHere }: { id: VersionId; opensHere: boolean }) {
  const place = useMyPlace()
  const { short, name } = versionById(id)
  return (
    <section>
      <h2 className="title-lg">{name}</h2>
      <p className="mt-2 text-[1.0625rem]">
        {opensHere ? "It's in the app. This phone will remember that you read in it." : "It belongs to its publisher, so it opens on YouVersion."} You can choose another Bible any time, at the top of every
        chapter.
      </p>
      <Button size="lg" className="mt-5 w-full" asChild>
        {opensHere ? (
          <InThisOne href={inVersion(refHref(place), id)} id={id}>
            Read the {short}
          </InThisOne>
        ) : (
          <a href={onYouVersion(place, id as PublishedVersion)} target="_blank" rel="noopener noreferrer">
            Open the {short}
          </a>
        )}
      </Button>
    </section>
  )
}
