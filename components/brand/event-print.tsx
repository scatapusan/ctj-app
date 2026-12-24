import { cn } from "@/lib/utils"
import { treadSvg, type TreadOptions } from "@/components/brand/tread"

interface EventPrintProps extends Partial<TreadOptions> {
  /** The event's id. The print is worked out from it. */
  seed: string
  className?: string
}

/**
 * An event's print as a block. Decoration: it is hidden from screen readers,
 * and never carries text except inside a solid plate.
 */
export function EventPrint({ seed, className, width = 360, height = 200, ...options }: EventPrintProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("overflow-hidden bg-foreground [&>svg]:block [&>svg]:h-full [&>svg]:w-full", className)}
      // Built by treadSvg from a hash of the id — numbers and fixed colours, no input text.
      dangerouslySetInnerHTML={{ __html: treadSvg(seed, { width, height, ...options }) }}
    />
  )
}
