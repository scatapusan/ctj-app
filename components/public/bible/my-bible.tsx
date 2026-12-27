"use client"

import Link from "next/link"
import { useKept } from "@/lib/bible/on-this-phone"
import { FIRST, inVersion, isOurs, VERSIONS, type OurVersion, type VersionId } from "@/lib/bible/versions"

/** The Bible this phone reads in: the one chosen last. The first one until the page is awake. */
export function useMyBible(): VersionId {
  const kept = useKept("ctj-bible-in")
  return VERSIONS.find(({ id }) => id === kept)?.id ?? FIRST
}

/** The one of ours that this phone could keep. For whoever reads in a publisher's, that's the first one. */
export function useMyBibleToKeep(): OurVersion {
  const mine = useMyBible()
  return isOurs(mine) ? mine : FIRST
}

/** A link to a chapter, in the Bible this phone reads in. */
export function ChapterLink({ href, ...link }: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={inVersion(href, useMyBible())} prefetch={false} {...link} />
}
