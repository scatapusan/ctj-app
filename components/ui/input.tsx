import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * 16px text (smaller makes iPhones zoom in) in a 52px box. Turns cream while
 * you're in it. `[readonly]` and not `read-only:`, because to a browser every
 * dropdown is read-only, and they all looked switched off. What's typed is as big
 * as someone likes their letters. The hint before that only as far as it fits.
 */
export const fieldClass =
  "w-full rounded-xl border-2 border-input bg-card px-3.5 text-base font-semibold text-foreground placeholder:text-[min(1em,5.5vw)] placeholder:font-medium placeholder:text-muted-foreground focus:bg-secondary aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:border-dashed disabled:border-border disabled:bg-disabled disabled:text-muted-foreground [&[readonly]]:bg-muted [&[readonly]]:text-muted-foreground"

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => (
  <input type={type} data-autofocus={props.autoFocus || undefined} className={cn(fieldClass, "h-[52px]", className)} ref={ref} {...props} />
))
Input.displayName = "Input"

export { Input }
