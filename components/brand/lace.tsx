import { cn } from "@/lib/utils"

const INK = "hsl(var(--foreground))"
const CORD = "hsl(var(--cord))"
const SUN = "hsl(var(--eyelet))"
const PAPER = "hsl(var(--background))"
const TIP = "hsl(var(--leather))"

interface LaceProps {
  /** One entry per eyelet: threaded or still open. */
  steps: { label: string; done: boolean }[]
  className?: string
  /** Draw the cord in on first render. */
  animate?: boolean
}

/**
 * A shoelace through eyelets: the ministry's way of drawing progress.
 *
 * It says what has been done, never what hasn't. A skipped eyelet simply stays
 * open with the cord behind it; nothing is locked, crossed out or scored. Each
 * step is real text underneath, so the picture is decoration for a screen
 * reader.
 */
export function Lace({ steps, className, animate }: LaceProps) {
  const width = 320
  const gap = width / steps.length
  const points = steps.map((_, i) => ({ x: gap * i + gap / 2, y: i % 2 ? 56 : 30 }))
  const reach = steps.reduce((last, step, i) => (step.done ? i : last), -1)

  let cord = "M-14 56"
  for (let i = 0; i <= reach; i++) {
    const from = i ? points[i - 1] : { x: -14, y: 56 }
    const to = points[i]
    const bend = (to.x - from.x) * 0.42
    cord += `C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`
  }
  const end = reach === -1 ? { x: -14, y: 56 } : points[reach]
  const loose = reach < steps.length - 1
  // With nothing threaded yet, the tip waits just short of the first eyelet.
  const tip = { x: reach === -1 ? 0 : end.x + 36, y: 50 }
  if (loose) cord += `C${end.x + 14} ${end.y} ${tip.x - 16} ${tip.y} ${tip.x} ${tip.y}`

  return (
    <div className={className}>
      <svg viewBox={`0 0 ${width} 86`} className="block w-full" aria-hidden="true">
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={16}
            fill={steps[i].done ? SUN : "hsl(var(--card))"}
            stroke={INK}
            strokeWidth={2.5}
            strokeDasharray={steps[i].done ? undefined : "4 4"}
            className="ya:[stroke-width:1.5]"
          />
        ))}
        <path
          d={cord}
          fill="none"
          stroke={INK}
          strokeWidth={12}
          pathLength={animate ? 400 : undefined}
          strokeDasharray={animate ? 400 : undefined}
          className={cn("ya:hidden", animate && "lace-draw")}
        />
        <path
          d={cord}
          fill="none"
          stroke={CORD}
          strokeWidth={7.5}
          pathLength={animate ? 400 : undefined}
          strokeDasharray={animate ? 400 : undefined}
          className={cn("ya:[stroke-width:4]", animate && "lace-draw")}
        />
        {loose && (
          <>
            <path d={`M${tip.x} ${tip.y}h15`} stroke={INK} strokeWidth={10} strokeLinecap="round" className="ya:[stroke-width:5]" />
            <path d={`M${tip.x + 1} ${tip.y}h13`} stroke={TIP} strokeWidth={5} strokeLinecap="round" className="ya:hidden" />
          </>
        )}
        {points.map((p, i) =>
          steps[i].done ? (
            // The front edge of the eyelet, so the cord passes through and not over.
            <path key={i} d={`M${p.x - 16} ${p.y}a16 16 0 0 1 32 0`} fill="none" stroke={INK} strokeWidth={2.5} className="ya:[stroke-width:1.5]" />
          ) : (
            <circle key={i} cx={p.x} cy={p.y} r={6} fill={PAPER} stroke={INK} strokeWidth={2.5} className="ya:[stroke-width:1.5]" />
          ),
        )}
      </svg>
      {/* Each under its own eyelet, so these letters stop where the next one begins. */}
      <ul className="grid text-center text-[min(0.8125rem,4vw,18px)] font-bold leading-tight" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((step) => (
          <li key={step.label} className={cn("px-0.5", !step.done && "text-muted-foreground")}>
            {step.label}
            <span className="sr-only">{step.done ? ": done" : ": no record yet"}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The slim version, for "step 2 of 3" at the top of a flow. */
export function LaceProgress({ step, of, label }: { step: number; of: number; label: string }) {
  const width = 200
  const xs = Array.from({ length: of }, (_, i) => 14 + (i * (width - 40)) / (of - 1))
  const at = xs[step - 1]
  const loose = step < of
  return (
    <div className="flex items-center gap-3">
      <svg viewBox={`0 0 ${width} 28`} className="h-7 w-[200px] shrink-0" aria-hidden="true">
        {xs.map((x, i) => (
          <circle key={x} cx={x} cy={14} r={9.5} fill={i < step ? SUN : PAPER} stroke={INK} strokeWidth={2.5} className="ya:[stroke-width:1.5]" />
        ))}
        <path d={`M-6 14L${at + (loose ? 20 : 0)} 14`} stroke={INK} strokeWidth={8} className="ya:hidden" />
        <path d={`M-6 14L${at + (loose ? 20 : 0)} 14`} stroke={CORD} strokeWidth={4.5} className="ya:[stroke-width:3]" />
        {loose && <path d={`M${at + 22} 14h8`} stroke={INK} strokeWidth={7} strokeLinecap="round" className="ya:[stroke-width:4]" />}
        {xs.map((x, i) => (i >= step ? <circle key={x} cx={x} cy={14} r={3.5} fill={INK} /> : null))}
      </svg>
      <p className="text-[0.8125rem] font-bold text-muted-foreground">
        <span className="sr-only">Step </span>
        {step} of {of}
        <span aria-hidden="true">, </span>
        <span className="sr-only">: </span>
        {label}
      </p>
    </div>
  )
}
