import { bibleAppHref, formatRef, type LinkedVersion, type Ref } from "@/lib/bible/refs"

const VERSIONS: [LinkedVersion, string][] = [
  ["NIV", "NIV"],
  ["MBB05", "Tagalog"],
]

/**
 * What this translation is, and the same passage in the ones people own. Those
 * belong to their publishers, so the app links to them and never holds a copy.
 */
export function Elsewhere({ refs }: { refs: Ref[] }) {
  return (
    <div className="text-sm text-muted-foreground">
      <p>
        These words are from the Berean Bible (BSB).<span className="print:hidden"> You can also read it on YouVersion:</span>
      </p>
      <ul className="mt-2 space-y-2 print:hidden">
        {refs.map((ref) => (
          <li key={formatRef(ref)} className="flex flex-wrap items-center gap-2">
            {refs.length > 1 && <span className="mr-1 font-bold">{formatRef(ref)}</span>}
            {VERSIONS.map(([version, name]) => (
              <a
                key={version}
                href={bibleAppHref(ref, version)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-full border-2 border-foreground bg-card px-4 text-[0.9375rem] font-extrabold text-foreground hover:bg-secondary active:bg-secondary"
              >
                {name}
                <span className="sr-only"> (opens another site)</span>
              </a>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
