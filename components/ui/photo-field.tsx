"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface PhotoFieldProps {
  label: string
  optional?: boolean
  hint?: React.ReactNode
  error?: string | null
  file: File | null
  onFile: (file: File | null) => void
  /** What's on file now, if anything. */
  currentUrl?: string | null
  /** A face goes in a circle, a picture in a frame. */
  shape?: "circle" | "frame"
  /** The words on the button when there's no photo yet. */
  chooseLabel?: string
  changeLabel?: string
  removeLabel?: string
  disabled?: boolean
  className?: string
}

/**
 * Pick a photo and see it. Sending it waits for the form (see lib/upload-photo).
 *
 * No `capture` attribute: on phones that opens the rear camera and skips the
 * gallery, which may be why only one member in four has a picture.
 */
export function PhotoField({
  label,
  optional,
  hint,
  error,
  file,
  onFile,
  currentUrl,
  shape = "frame",
  chooseLabel = "Choose a photo",
  changeLabel = "Change",
  removeLabel = "Remove",
  disabled,
  className,
}: PhotoFieldProps) {
  const id = React.useId()
  const input = React.useRef<HTMLInputElement>(null)
  const [preview, setPreview] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const shown = preview ?? currentUrl ?? null
  return (
    <div className={cn("space-y-1.5", className)}>
      <p id={`${id}-label`} className="text-[0.9375rem] font-bold">
        {label}
        {optional && <span className="font-semibold text-muted-foreground"> (optional)</span>}
      </p>
      <div
        className={cn(
          "flex items-center gap-4 rounded-xl border-2 p-3",
          error ? "border-destructive" : shown ? "border-foreground bg-card" : "border-dashed border-border",
        )}
      >
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt={file ? "The photo you picked" : "The photo on file"}
            className={cn("size-20 shrink-0 border-2 border-foreground object-cover", shape === "circle" ? "rounded-full" : "rounded-lg")}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => input.current?.click()}
              aria-describedby={[`${id}-label`, error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ")}
            >
              {shown ? changeLabel : chooseLabel}
            </Button>
            {file && (
              <Button variant="link" size="sm" disabled={disabled} onClick={() => onFile(null)}>
                {removeLabel}
              </Button>
            )}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          disabled={disabled}
          onChange={(event) => {
            const picked = event.target.files?.[0]
            // So picking the same photo again after removing it still counts.
            event.target.value = ""
            if (picked) onFile(picked)
          }}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
