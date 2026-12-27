const CORD = "hsl(var(--cord))"
const SUN = "hsl(var(--eyelet))"

/** A lace with a hole for each step, threaded as far as we've come. The words beside it say the same. */
export function StepLace({ step, of }: { step: number; of: number }) {
  const width = 320
  const gap = width / of
  const r = Math.min(8, gap * 0.36)
  const xs = Array.from({ length: of }, (_, i) => gap * i + gap / 2)
  const end = xs[step - 1] + (step < of ? gap * 0.45 : 0)
  return (
    <svg viewBox={`0 0 ${width} 22`} className="block w-full max-w-md" aria-hidden="true">
      {xs.map((x, i) => (
        <circle key={x} cx={x} cy={11} r={r} fill={i < step ? SUN : "none"} stroke="currentColor" strokeWidth={2} className="ya:[stroke-width:1.25]" />
      ))}
      <path d={`M-6 11H${end}`} stroke="currentColor" strokeWidth={7} strokeLinecap="round" className="ya:hidden" />
      <path d={`M-6 11H${end}`} stroke={CORD} strokeWidth={4} strokeLinecap="round" className="ya:[stroke-width:3]" />
      {xs.slice(step).map((x) => (
        <circle key={x} cx={x} cy={11} r={r * 0.4} fill="currentColor" />
      ))}
    </svg>
  )
}
