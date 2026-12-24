import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"

/** Between events, or when we couldn't ask. The two must not read the same. */
export function NoEvent({ loaded }: { loaded: boolean }) {
  return (
    <article className="panel overflow-hidden">
      <EventPrint
        seed="ctj-marikina"
        width={360}
        height={196}
        pivotAt={[0.84, 0.16]}
        className="h-[clamp(9rem,42vw,13rem)] border-b-2 border-foreground"
      />
      <div className="px-4 pb-5 pt-4">
        <h1 className="title-xl">{loaded ? "Pahinga muna tayo." : "Tara, kita-kits!"}</h1>
        <p className="mt-2 text-[17px] font-semibold text-muted-foreground">
          {loaded
            ? "Wala pang naka-schedule na event. Abangan sa GC!"
            : "Hindi namin ma-load ang event ngayon, pero kung nandito ka na, puwede kang mag-check in."}
        </p>
      </div>
    </article>
  )
}

/** The way to someone's own page, for when there's nothing else to do here. */
export function MyWalkLink() {
  return (
    <Link href="/me" className="flex items-center gap-3 border-t-2 border-dashed border-border pt-5">
      <span className="min-w-0 flex-1">
        <span className="title-md block">Ang lakad ko</span>
        <span className="block text-[15px] text-muted-foreground">
          Ang mga napuntahan mo, at ang details mo.
        </span>
      </span>
      <Chevron />
    </Link>
  )
}
