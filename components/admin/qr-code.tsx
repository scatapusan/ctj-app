import { qrPath } from "@/lib/qr"
import { cn } from "@/lib/utils"

/** A QR code that fills its box. Put it on white, with some space around it: `by-day bg-card`. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { path, size } = qrPath(text)
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={cn("block aspect-square w-full fill-foreground", className)}>
      <path d={path} shapeRendering="crispEdges" />
    </svg>
  )
}
