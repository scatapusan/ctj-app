"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

interface FieldProps {
  label: React.ReactNode
  /** Marks the ones that can be skipped. Everything unmarked is required. */
  optional?: boolean
  hint?: React.ReactNode
  error?: string | null
  className?: string
  /** One form control. It gets its id, description and error wired up here. */
  children: React.ReactElement<Record<string, unknown>>
}

/**
 * A label, its control, a hint and an error, tied together for screen readers.
 *
 * Optional fields say so, instead of required ones wearing an asterisk: people
 * don't read asterisks, and a twelve-year-old will fill in all thirty boxes if
 * nothing says they don't have to.
 */
export function Field({ label, optional, hint, error, className, children }: FieldProps) {
  const auto = React.useId()
  const id = (children.props.id as string | undefined) ?? auto
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[0.9375rem] font-bold">
        {label}
        {optional && <span className="font-semibold text-muted-foreground"> (optional)</span>}
      </label>
      {React.cloneElement(children, {
        id,
        "aria-describedby": [errorId, hintId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {error && (
        <p id={errorId} className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

/** Something went wrong with the whole step. Announced the moment it appears. */
export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg border-2 border-destructive bg-card px-3.5 py-3 text-[0.9375rem] font-bold text-destructive">
      {children}
    </p>
  )
}
