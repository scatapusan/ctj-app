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
    <p className="text-sm text-muted-foreground">
      Berean Bible (BSB).{" "}
      <span className="print:hidden">
        Read it on YouVersion:{" "}
        {refs.map((ref, i) => (
          <span key={formatRef(ref)}>
            {i > 0 && "; "}
            {refs.length > 1 && `${formatRef(ref)} in `}
            {VERSIONS.map(([version, name], n) => (
              <span key={version}>
                {n > 0 && " or "}
                <a href={bibleAppHref(ref, version)} target="_blank" rel="noopener noreferrer" className="link inline-block py-1">
                  {name}
                  <span className="sr-only"> (opens another site)</span>
                </a>
              </span>
            ))}
          </span>
        ))}
      </span>
    </p>
  )
}
