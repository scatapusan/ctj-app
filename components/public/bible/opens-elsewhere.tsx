import { InThisOne } from "@/components/public/bible/my-bible"
import { Button } from "@/components/ui/button"
import { formatRefs, lookUpHref, type Ref } from "@/lib/bible/refs"
import { inVersion, onYouVersion, versionById, type PublishedVersion, type VersionId } from "@/lib/bible/versions"

/** Somebody wants a passage in a Bible that we can't show: where it opens, and the same words here. All `refs` are in one chapter. */
export function OpensElsewhere({ refs, id, instead, as: Heading = "h2" }: { refs: Ref[]; id: PublishedVersion; /** The one they read in otherwise. */ instead: VersionId; as?: "h1" | "h2" }) {
  const { short, name } = versionById(id)
  return (
    <section>
      <Heading className={Heading === "h1" ? "title-xl" : "title-lg"}>
        {formatRefs(refs)} in the {short}
      </Heading>
      <p className="mt-3 text-[1.0625rem]">The {name} belongs to its publisher, so we can&apos;t show it here right now. It opens on YouVersion.</p>
      <div className="mt-6 grid gap-3">
        <Button size="lg" asChild>
          <a href={onYouVersion(refs[0], id)} target="_blank" rel="noopener noreferrer">
            Open the {short}
          </a>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <InThisOne href={inVersion(lookUpHref(refs), instead)} id={instead}>
            Read it here in the {versionById(instead).short}
          </InThisOne>
        </Button>
      </div>
    </section>
  )
}
