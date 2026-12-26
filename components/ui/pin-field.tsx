"use client"

import * as React from "react"

import { fieldClass } from "@/components/ui/input"
import { PIN_MAX } from "@/lib/pin"
import { cn } from "@/lib/utils"

/**
 * One box for a PIN of 4 to 8 digits. The old screen had exactly four boxes, so
 * a leader given a six-digit PIN could sign in to the console but never open
 * their own profile.
 */
export const PinField = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
    value: string
    onValueChange: (value: string) => void
    /** "current-password" to sign in, "new-password" when choosing one. */
    autoComplete: "current-password" | "new-password"
    maxLength?: number
  }
>(({ value, onValueChange, className, maxLength = PIN_MAX, ...props }, ref) => (
  <input
    ref={ref}
    data-autofocus={props.autoFocus || undefined}
    type="password"
    inputMode="numeric"
    pattern="[0-9]*"
    value={value}
    maxLength={maxLength}
    onChange={(event) => onValueChange(event.target.value.replace(/\D/g, "").slice(0, maxLength))}
    className={cn(fieldClass, "h-14 text-center text-[min(1.5rem,8.5vw)] font-black tabular-nums tracking-[0.35em] placeholder:tracking-normal", className)}
    {...props}
  />
))
PinField.displayName = "PinField"
