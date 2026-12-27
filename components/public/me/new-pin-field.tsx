"use client"

import { useId, useState } from "react"
import { fieldClass } from "@/components/ui/input"
import { PIN_MAX } from "@/lib/pin"
import { cn } from "@/lib/utils"

/** Choosing a PIN. It can be shown, so nobody has to type it twice to be sure. */
export function NewPinField({
  ref,
  label,
  value,
  onChange,
  error,
}: {
  ref?: React.Ref<HTMLInputElement>
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
}) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[0.9375rem] font-bold">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          type={shown ? "text" : "password"}
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={PIN_MAX}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className={cn(fieldClass, "h-14 pr-24 text-2xl font-black tabular-nums tracking-[0.25em]")}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          className="absolute inset-y-1.5 right-1.5 min-w-[5rem] rounded-lg px-3 text-[0.9375rem] font-extrabold underline underline-offset-4"
        >
          <span key={String(shown)}>{shown ? "Hide" : "Show"}</span>
          <span className="sr-only"> the PIN</span>
        </button>
      </div>
      {/* Here even when it's empty, or a screen reader wouldn't say what comes into it. */}
      <div aria-live="assertive" className="!mt-0">
        {error && (
          <p id={`${id}-error`} className="mt-1.5 text-sm font-bold text-destructive">
            {error}
          </p>
        )}
      </div>
      {!error && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          4 to 8 digits. Pick one your friends couldn&apos;t guess.
        </p>
      )}
    </div>
  )
}
