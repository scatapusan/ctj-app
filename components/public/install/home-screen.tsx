import { EventPrint } from "@/components/brand/event-print"
import { OurIcon } from "@/components/public/install/our-icon"

/** It lies on the page, so its colors go with the page. */
const [INK, GRAY, SOFT] = ["hsl(var(--foreground))", "hsl(var(--muted-foreground))", "hsl(var(--muted))"]
/** Chatting, watching, listening: the apps people open every day. */
const OTHERS = [
  { x: 40, path: "M-9 7l1.5 -4A8 7.5 0 1 1 -3 7Z" },
  { x: 120, path: "M-6 -8L8 0L-6 8Z" },
  { x: 280, path: "M-4 7V-7L7 -9V5M-4 7a3 3 0 1 1 -3 -3h3M7 5a3 3 0 1 1 -3 -3h3" },
]

/** Where the app goes. Dashed until it's there, like everything here that hasn't happened yet. */
export function HomeScreen({ there }: { there: boolean }) {
  return (
    <div className="relative h-32 overflow-hidden rounded-2xl border-2 border-edge">
      <EventPrint seed="ctj-marikina" width={360} height={132} pivotAt={[0.84, 0.1]} className="h-full" />
      <div className="absolute inset-x-3.5 inset-y-4 rounded-xl border-2 border-edge bg-background">
        <svg viewBox="0 0 320 92" className="size-full" aria-hidden="true">
          {OTHERS.map(({ x, path }) => (
            <g key={x} transform={`translate(${x} 39)`} strokeLinecap="round" strokeLinejoin="round">
              <rect x={-22} y={-22} width={44} height={44} rx={12} fill={SOFT} />
              <path d={path} fill="none" stroke={GRAY} strokeWidth={2.5} />
              <path d="M-13 34h26" stroke={SOFT} strokeWidth={6} />
            </g>
          ))}
          {there ? (
            <>
              <rect x={178} y={17} width={50} height={50} rx={13} fill={GRAY} />
              <OurIcon x={174} y={13} size={50} />
            </>
          ) : (
            <rect x={175} y={14} width={48} height={48} rx={12} fill="hsl(var(--card))" stroke={INK} strokeWidth={2.5} strokeDasharray="6 5" />
          )}
          <text x={200} y={78} fontSize={12} fontWeight={800} fill={INK} textAnchor="middle">
            {there ? "CTJ Marikina" : "Here"}
          </text>
        </svg>
      </div>
    </div>
  )
}
