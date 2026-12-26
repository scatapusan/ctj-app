"use client"

import * as React from "react"
import { Textarea, type TextareaProps } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

/** As tall as what's in it, so a leader can read all of it back. */
export function GrowingTextarea({ className, ...props }: TextareaProps) {
  const box = React.useRef<HTMLTextAreaElement>(null)
  React.useLayoutEffect(() => {
    const { style, offsetHeight, clientHeight } = box.current!
    style.height = "auto"
    // Its borders count as well.
    style.height = `${box.current!.scrollHeight + offsetHeight - clientHeight}px`
  }, [props.value])
  return <Textarea ref={box} rows={2} className={cn("min-h-[5rem] resize-none", className)} {...props} />
}
