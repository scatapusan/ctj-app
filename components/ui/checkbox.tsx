"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"

import { cn } from "@/lib/utils"

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer grid size-6 shrink-0 place-content-center rounded-sm border-2 border-foreground bg-card data-[state=checked]:bg-foreground disabled:cursor-not-allowed disabled:border-dashed disabled:border-border disabled:bg-disabled",
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator>
      <svg viewBox="0 0 16 16" className="size-4 text-primary" aria-hidden="true">
        <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

/** A checkbox whose whole row can be tapped. */
export function CheckRow({
  checked,
  onCheckedChange,
  error,
  disabled,
  children,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  error?: string | null
  disabled?: boolean
  children: React.ReactNode
}) {
  const id = React.useId()
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className={cn(
          "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 bg-secondary px-3.5 py-3.5 text-[0.9375rem] font-semibold leading-snug",
          error ? "border-destructive" : "border-foreground",
        )}
      >
        <Checkbox
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-invalid={error ? true : undefined}
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export { Checkbox }
