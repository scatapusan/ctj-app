"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

interface ChoiceGroupProps<T extends string> {
  legend: React.ReactNode
  /** Keep the legend for screen readers only. */
  hideLegend?: boolean
  value: T | null
  onChange: (value: T) => void
  options: { value: T; label: React.ReactNode; hint?: React.ReactNode; disabled?: boolean }[]
  columns?: 1 | 2 | 3
  error?: string | null
  className?: string
}

/** Pick one, as cards with room for a thumb. Real radio buttons underneath. */
export function ChoiceGroup<T extends string>({
  legend,
  hideLegend,
  value,
  onChange,
  options,
  columns = 1,
  error,
  className,
}: ChoiceGroupProps<T>) {
  const name = React.useId()
  return (
    <fieldset className={cn("min-w-0", className)} aria-describedby={error ? `${name}-error` : undefined}>
      <legend className={cn("mb-1.5 text-[0.9375rem] font-bold", hideLegend && "sr-only")}>{legend}</legend>
      <div className={cn("grid gap-2.5", columns === 2 && "grid-cols-two", columns === 3 && "grid-cols-3")}>
        {options.map((option) => {
          const chosen = option.value === value
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                option.disabled
                  ? "cursor-not-allowed border-dashed border-border bg-disabled text-muted-foreground"
                  : chosen
                    ? "border-foreground bg-secondary shadow-pop-sm"
                    : error
                      ? "border-destructive bg-card"
                      : "border-border bg-card hover:border-foreground",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={chosen}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                // The card's own ring needs :has(), which Chrome 104 and older don't know.
                className="grid size-[22px] shrink-0 place-items-center rounded-full border-2 border-foreground bg-card peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring supports-[selector(:has(a))]:peer-focus-visible:outline-none"
              >
                {chosen && <span className="size-2.5 rounded-full bg-foreground" />}
              </span>
              <span className="min-w-0">
                <span className="block font-extrabold leading-tight">{option.label}</span>
                {option.hint && <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{option.hint}</span>}
              </span>
            </label>
          )
        })}
      </div>
      {error && (
        <p id={`${name}-error`} className="mt-1.5 text-sm font-bold text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** Narrow a list down. One row that scrolls sideways on a phone. */
export function FilterChips<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  /** What is being filtered, for a screen reader. */
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; count?: number }[]
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn("scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 print:hidden", className)}>
      {options.map((option) => {
        const on = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 text-[0.9375rem] font-extrabold",
              on ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", on ? "text-on-ink" : "text-muted-foreground")}>{option.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
