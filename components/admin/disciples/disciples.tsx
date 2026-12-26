"use client"

import { useSearchParams } from "next/navigation"
import { Everyone } from "@/components/admin/disciples/everyone"
import { Lifelines } from "@/components/admin/disciples/lifelines"
import { DisciplesMap } from "@/components/admin/disciples/map/map"
import { Mine } from "@/components/admin/disciples/mine"
import { NamesPeopleWrote } from "@/components/admin/disciples/names-people-wrote"
import { NeedsUpdate } from "@/components/admin/disciples/needs-update"
import { useDisciples } from "@/components/admin/disciples/use-disciples"
import { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { useLinks } from "@/components/admin/disciples/use-links"
import { useTalked } from "@/components/admin/disciples/use-talked"
import { useWeMet } from "@/components/admin/disciples/use-we-met"
import { PageHeader } from "@/components/admin/shell"
import { replaceInAddress } from "@/components/admin/use-opened"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** What the address calls them (?view=). */
const VIEWS = { mine: "Mine", map: "Map", lifelines: "Lifelines", everyone: "Everyone" }
type View = keyof typeof VIEWS

/** Who walks with whom: this leader's own people, the map, the Lifelines, and everyone. One request feeds all of it. */
export function Disciples({ origin }: { origin: string }) {
  const disciples = useDisciples()
  const { data, error, reload } = disciples
  const params = useSearchParams()
  const wanted = params.get("view") ?? ""
  // A list to go through once, reached from Everyone. It isn't one of the four.
  const naming = wanted === "names"
  const view: View = naming ? "everyone" : wanted in VIEWS ? (wanted as View) : "mine"

  // Here and not in the views, so an Undo still works after switching.
  const weMet = useWeMet(disciples)
  const links = useLinks(disciples)
  const changeLifeline = useLifelines(disciples)
  const talked = useTalked(disciples)

  if (data && !data.enabled) {
    return (
      <>
        <PageHeader title="Disciples" />
        <NeedsUpdate />
      </>
    )
  }
  return (
    <>
      {!naming && (
        <>
          <PageHeader title="Disciples" />
          <Views value={view} onChange={(next) => replaceInAddress("view", next === "mine" ? null : next)} />
        </>
      )}
      {error && data && (
        <div className="mb-5">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      {!data ? (
        error ? (
          <LoadError message={error} onRetry={reload} />
        ) : (
          <DisciplesLoading />
        )
      ) : naming ? (
        <NamesPeopleWrote data={data} links={links} changeLifeline={changeLifeline} change={disciples.change} />
      ) : view === "mine" ? (
        <Mine data={data} origin={origin} links={links} changeLifeline={changeLifeline} change={disciples.change} weMet={weMet.open} sayTalked={talked.say} />
      ) : view === "map" ? (
        <DisciplesMap data={data} links={links} sayTalked={talked.say} weMet={weMet.open} />
      ) : view === "lifelines" ? (
        <Lifelines data={data} change={disciples.change} />
      ) : (
        <Everyone data={data} links={links} changeLifeline={changeLifeline} />
      )}
      {weMet.sheet}
      {talked.sheet}
      {links.confirmDialog}
    </>
  )
}

function Views({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <div role="group" aria-label="Show" className="mb-6 grid max-w-md grid-cols-4 rounded-full border-2 border-foreground bg-card p-1">
      {(Object.keys(VIEWS) as View[]).map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(view)}
          className={cn("min-h-11 rounded-full text-[15px] font-extrabold", view === value ? "bg-foreground text-background" : "hover:bg-secondary")}
        >
          {VIEWS[view]}
        </button>
      ))}
    </div>
  )
}

function DisciplesLoading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-36 rounded-2xl" />
      <Loading label="Loading who walks with whom" rows={3} />
    </div>
  )
}
