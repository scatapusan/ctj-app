import * as React from "react"

import { fieldClass } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => (
  <textarea data-autofocus={props.autoFocus || undefined} className={cn(fieldClass, "min-h-[88px] py-3", className)} ref={ref} {...props} />
))
Textarea.displayName = "Textarea"

export { Textarea }
