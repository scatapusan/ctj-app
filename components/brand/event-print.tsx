import { cn } from "@/lib/utils"
import { brogueSvg } from "@/components/brand/brogue"
import { treadSvg, type TreadOptions } from "@/components/brand/tread"

interface EventPrintProps extends Partial<TreadOptions> {
  /** The event's id. The print is worked out from it. */
  seed: string
  className?: string
}

/**
 * An event's print as a block. Decoration: it is hidden from screen readers,
 * and never carries text except inside a solid plate. Many of these pages are
 * made once for everybody, so both looks are in there, and the phone shows one.
 */
export function EventPrint({ seed, className, width = 360, height = 200, ...options }: EventPrintProps) {
  // Built from a hash of the id — numbers and fixed colors, no input text.
  const [tread, brogue] = [treadSvg, brogueSvg].map((draw) => ({ __html: draw(seed, { width, height, ...options }) }))
  return (
    <div aria-hidden="true" className={cn("overflow-hidden bg-foreground [&_svg]:block [&_svg]:h-full [&_svg]:w-full", className)}>
      <div className="size-full ya:hidden" dangerouslySetInnerHTML={tread} />
      <div className="hidden size-full ya:block" dangerouslySetInnerHTML={brogue} />
    </div>
  )
}
