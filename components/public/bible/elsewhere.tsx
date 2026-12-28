import Link from "next/link"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { TagalogRights } from "@/components/public/bible/tagalog-rights"
import { formatRef, refHref, type Ref } from "@/lib/bible/refs"
import { BEST_KNOWN, inVersion, isOurs, onYouVersion, TAGALOG, versionById, type PublishedVersion, type VersionId } from "@/lib/bible/versions"

const chip =
  "inline-flex min-h-11 items-center rounded-full border-2 border-edge bg-card px-4 text-[0.9375rem] font-extrabold text-foreground hover:bg-secondary active:bg-secondary"

/** What people call them. Hardly anybody knows a Tagalog one by its letters. */
const nameOf = (id: VersionId) => (id === TAGALOG ? "Tagalog" : id === "mbb" ? "Magandang Balita" : versionById(id).short)

/**
 * Under a passage in a lesson: which translation it is, and the same verses in
 * the Bibles people know. Ours open in the reader, and so do the publishers' that
 * are lent to us (`lent`). The rest open on YouVersion.
 */
export function Elsewhere({ refs, lent = [], inTagalog }: { refs: Ref[]; lent?: PublishedVersion[]; /** The passage above it is. */ inTagalog?: boolean }) {
  const others: readonly VersionId[] = inTagalog ? (["mbb", ...BEST_KNOWN.filter((id) => id !== TAGALOG)] as const) : BEST_KNOWN
  return (
    <div className="text-sm text-muted-foreground">
      <p>
        {inTagalog ? (
          <>
            These words are from <span lang="fil">{versionById(TAGALOG).name}</span> (ASND). The questions go by the English ones.
          </>
        ) : (
          "These words are from the Berean Bible (BSB)."
        )}
        <span className="print:hidden"> You can also read it in:</span>
      </p>
      <ul className="mt-2 space-y-2 print:hidden">
        {refs.map((ref) => (
          <li key={formatRef(ref)} className="flex flex-wrap items-center gap-2">
            {refs.length > 1 && <span className="mr-1 font-bold">{formatRef(ref)}</span>}
            {others.map((id) =>
              isOurs(id) || lent.includes(id) ? (
                // A search engine that went on from here would read a publisher's whole Bible with the church's key.
                <Link key={id} href={inVersion(refHref(ref), id)} prefetch={false} rel={isOurs(id) ? undefined : "nofollow"} className={`${chip} gap-2`}>
                  <OnTheWay>{nameOf(id)}</OnTheWay>
                </Link>
              ) : (
                <a key={id} href={onYouVersion(ref, id)} target="_blank" rel="noopener noreferrer" className={chip}>
                  {nameOf(id)}
                  <span className="sr-only"> (opens another site)</span>
                </a>
              ),
            )}
          </li>
        ))}
      </ul>
      {inTagalog && (
        <div className="mt-3">
          <TagalogRights />
        </div>
      )}
    </div>
  )
}
