import * as React from "react"

import { fieldClass } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** The phone's own picker, in the app's clothes. */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <span className="relative block">
      <select ref={ref} className={cn(fieldClass, "h-[52px] appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2"
      >
        <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  ),
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
