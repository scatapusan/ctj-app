import { forwardRef } from "react"
import { Face } from "@/components/admin/disciples/map/face"
import { giveTo, heldAt, type Dragged } from "@/components/admin/disciples/map/use-drag"
import type { DisciplePerson } from "@/lib/api-types"
import { useCoversThePage } from "@/lib/open-sheets"
import { cn } from "@/lib/utils"

/** What a drop on the empty circle means. Nobody has this id. */
export const NOBODY = "nobody"

/** Up to this many fit on any phone. With more of them the faces are smaller, but there are never six in a row: that would cut off their names. */
const FEW = 14

/**
 * Everyone who can take the person that's held, within reach of the thumb that
 * holds them. A phone shows a web or two at a time, and the right one can be far away.
 */
export function Tray({
  dragged: { person, over },
  now,
  disciplers,
  today,
  nameOf,
}: {
  dragged: Dragged
  /** Who disciples them until now. */
  now: DisciplePerson | null
  disciplers: DisciplePerson[]
  today: string
  nameOf: (person: DisciplePerson) => string
}) {
  // The message about the last one lies where the faces come up, so it goes to the top.
  useCoversThePage(true)
  const onto = ontoWhom(over, disciplers, nameOf) ?? "someone"
  const choices = disciplers.filter(({ memberId }) => memberId !== now?.memberId && memberId !== person.memberId)
  const small = choices.length > FEW
  const target = "grid grid-cols-[minmax(0,1fr)] items-center justify-items-center rounded-xl border-2 border-dashed border-border py-1"
  const landing = "border-solid border-edge bg-primary text-primary-foreground"
  return (
    <div className="sheet-in fixed inset-x-0 bottom-0 z-50 border-t-2 border-edge bg-background px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5">
      {/* The names under the faces are short, and there may be two of the same. */}
      <p key={onto} className="mb-2 break-words text-center text-[15px] font-extrabold leading-tight">
        Drop {nameOf(person)} on {onto}
      </p>
      <ul data-tray className="mx-auto grid max-h-[50vh] max-w-xl grid-cols-5 gap-1.5 overflow-hidden">
        {choices.map((one) => (
          <li key={one.memberId} {...giveTo(one.memberId)} className={cn(target, over === one.memberId && landing)}>
            <Face person={one} name={nameOf(one)} today={today} small={small} bare twoLines />
          </li>
        ))}
        {now && (
          <li {...giveTo(NOBODY)} className={cn(target, over === NOBODY && landing)}>
            <span className="flex flex-col items-center">
              <span className={cn("rounded-full border-2 border-dashed border-edge", small ? "size-[44px]" : "size-[52px]")} />
              <span className="mt-[4px] text-[14px] font-extrabold leading-tight">Nobody</span>
            </span>
          </li>
        )}
      </ul>
    </div>
  )
}

/** Who would get them: 'you', 'nobody', or a whole name, because two of the faces may say John Paul D. */
export function ontoWhom(over: string | null, disciplers: DisciplePerson[], nameOf: (person: DisciplePerson) => string): string | null {
  if (over === NOBODY) return "nobody"
  const under = disciplers.find(({ memberId }) => memberId === over)
  return under ? (nameOf(under) === "You" ? "you" : `${under.firstName} ${under.lastName}`.trim()) : null
}

/**
 * Whoever is held. From here on `at` moves them: see useDrag. It says who would
 * get them, too. That's where people are looking, and it covers what's above the
 * finger.
 */
export const Held = forwardRef<HTMLDivElement, { dragged: Dragged; name: string; today: string; onto: string | null }>(function Held({ dragged, name, today, onto }, at) {
  return (
    <div
      ref={at}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed left-0 top-0 z-[60] overflow-hidden rounded-2xl border-2 border-edge bg-card pt-1.5 shadow-pop will-change-transform",
        onto ? "w-[150px]" : "w-[84px] pb-1.5",
      )}
      style={{ transform: heldAt(dragged.from, dragged.touch) }}
    >
      <Face person={dragged.person} name={name} today={today} />
      {/* New words are a new element: on a page that Chrome translates, changing the old ones wouldn't show. */}
      {onto && <p key={onto} className="mt-1.5 break-words border-t-2 border-edge bg-primary text-primary-foreground px-2 py-1 text-center text-[14px] font-extrabold leading-tight">to {onto}</p>}
    </div>
  )
})
