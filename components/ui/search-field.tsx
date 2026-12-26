"use client"

import * as React from "react"

import { fieldClass } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface SearchFieldProps {
  /** For screen readers; the placeholder says it to everyone else. */
  label: string
  placeholder?: string
  value: string
  onValueChange: (value: string) => void
  autoFocus?: boolean
  className?: string
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
}

/** Search as you type, with a clear button big enough to hit in a queue. */
export const SearchField = React.forwardRef<HTMLInputElement, SearchFieldProps>(
  ({ label, placeholder = "Name or nickname", value, onValueChange, className, ...props }, ref) => {
    const own = React.useRef<HTMLInputElement>(null)
    React.useImperativeHandle(ref, () => own.current!)
    return (
      <div className={cn("relative print:hidden", className)}>
        <svg viewBox="0 0 20 20" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <input
          ref={own}
          type="search"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className={cn(fieldClass, "h-14 pl-12 pr-14 text-lg [&::-webkit-search-cancel-button]:hidden")}
          {...props}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onValueChange("")
              own.current?.focus()
            }}
            className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    )
  },
)
SearchField.displayName = "SearchField"
