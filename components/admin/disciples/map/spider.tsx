import { Face } from "@/components/admin/disciples/map/face"
import { giveTo, type useDrag } from "@/components/admin/disciples/map/use-drag"
import { FACE_ABOVE, placesFor, WIDTH, type Point, type Web } from "@/components/admin/disciples/map/web"
import type { DisciplePerson } from "@/lib/api-types"
import { laceOf, type Lace } from "@/lib/keeping-up"
import { cn } from "@/lib/utils"

const INK = "hsl(var(--foreground))"

/** From one person to another. Thick when they've talked lately, thin when it's been a while, dotted when it's been long. */
export function LaceLine({ d, lace, drawn = false }: { d: string; lace: Lace; drawn?: boolean }) {
  const line = {
    d,
    fill: "none",
    strokeLinecap: "round",
    vectorEffect: "non-scaling-stroke",
    className: drawn ? "motion-safe:animate-[fade-in_600ms_ease-out]" : undefined,
  } as const
  if (lace === "dashed") return <path {...line} stroke={INK} strokeWidth={2.5} strokeDasharray="1 8" />
  return (
    <>
      <path {...line} stroke={INK} strokeWidth={lace === "tight" ? 9 : 5.5} className={cn(line.className, lace === "tight" ? "ya:hidden" : "ya:[stroke-width:3.5]")} />
      <path {...line} stroke={lace === "tight" ? "hsl(var(--cord))" : "hsl(var(--background))"} strokeWidth={lace === "tight" ? 5 : 2} className={cn(line.className, lace === "tight" ? "ya:[stroke-width:4]" : "ya:[stroke-width:1.75]")} />
    </>
  )
}

const at = ({ x, y }: Point, height: number) => ({ left: `${(x / WIDTH) * 100}%`, top: `${(y / height) * 100}%` })

/** The webs stand in rows of this many pixels, so that a short one leaves no hole beside a tall one. */
const ROW_PX = 4
const GAP_PX = 16
export const inRows = { gridAutoRows: ROW_PX }

/** One person in the middle and everyone they disciple around them, each on a lace of their own. */
export function Spider({
  web: { hub, around },
  today,
  nameOf,
  held,
  over,
  landed,
  countOf,
  isChosen,
  about,
  handles,
  onTap,
}: {
  web: Web
  today: string
  nameOf: (person: DisciplePerson) => string
  /** Whoever is picked up right now. */
  held: DisciplePerson | null
  /** The one who's held would land here. */
  over: boolean
  /** Who has just been put here. */
  landed: string | null
  /** How many somebody disciples. */
  countOf: (memberId: string) => number
  isChosen: (person: DisciplePerson) => boolean
  about: React.ComponentProps<typeof Face>["about"]
  handles: ReturnType<typeof useDrag>["handles"]
  onTap: (person: DisciplePerson) => void
}) {
  const { height, hub: middle, around: places } = placesFor(around.length)
  const name = nameOf(hub)
  const canLand = held !== null && held.memberId !== hub.memberId && !around.some((person) => person.memberId === held.memberId)
  // Joined halfway, the threads look like the web they are.
  const from = { x: middle.x, y: middle.y - FACE_ABOVE.hub }
  const faces = places.map(({ x, y }) => ({ x, y: y - FACE_ABOVE.around }))
  const thread = (part: number) => faces.map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${from.x + (x - from.x) * part} ${from.y + (y - from.y) * part}`).join("") + "Z"
  return (
    <section
      {...(canLand && giveTo(hub.memberId))}
      aria-label={`${name}: ${around.length} ${around.length === 1 ? "disciple" : "disciples"}`}
      style={{ gridRowEnd: `span ${Math.ceil((height + 4 + GAP_PX) / ROW_PX)}` }}
      className={cn(
        "panel self-start break-inside-avoid [--ground:hsl(var(--card))]",
        canLand && "border-dashed",
        over && "border-solid bg-secondary [--ground:hsl(var(--secondary))]",
      )}
    >
      <div className="relative mx-auto w-full max-w-[26rem]" style={{ height }}>
        <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          {faces.length > 2 && [0.56, 0.8].map((part) => <path key={part} d={thread(part)} fill="none" stroke="hsl(var(--muted-foreground) / 0.25)" strokeWidth={2} vectorEffect="non-scaling-stroke" />)}
          {around.map((person, i) => (
            <LaceLine key={person.memberId} d={`M${from.x} ${from.y}L${faces[i].x} ${faces[i].y}`} lace={laceOf(person.talked, today)} drawn={landed === person.memberId} />
          ))}
        </svg>
        <button type="button" aria-haspopup="dialog" onClick={() => onTap(hub)} className="absolute w-24 -translate-x-1/2 -translate-y-1/2 rounded-xl" style={at(middle, height)}>
          <Face person={hub} name={name} today={today} hub />
        </button>
        <ul>
          {around.map((person, i) => (
            <li
              key={person.memberId}
              className={cn("absolute w-[84px] -translate-x-1/2 -translate-y-1/2", landed === person.memberId && "motion-safe:animate-[fade-in_400ms_ease-out]")}
              style={at(places[i], height)}
            >
              <Holdable person={person} held={held} onTap={() => onTap(person)} handles={handles}>
                <Face person={person} name={nameOf(person)} today={today} has={countOf(person.memberId)} chosen={isChosen(person)} about={about} />
              </Holdable>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** Somebody who can be tapped, or picked up and put with somebody else. */
export function Holdable({
  person,
  held,
  handles,
  onTap,
  children,
}: {
  person: DisciplePerson
  held: DisciplePerson | null
  handles: ReturnType<typeof useDrag>["handles"]
  onTap: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      {...handles(person, onTap)}
      className={cn(
        "block w-full cursor-grab select-none rounded-xl py-1 [-webkit-touch-callout:none] hover:bg-secondary/60",
        // Their place stays, empty, until they're put down.
        held?.memberId === person.memberId && "rounded-2xl outline-dashed outline-2 outline-border [&>*]:invisible",
      )}
    >
      {children}
    </button>
  )
}
