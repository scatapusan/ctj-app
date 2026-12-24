"use client"

import * as React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"

import { cn } from "@/lib/utils"

/** A fixed tint per person, so two people without photos don't look the same. Never leaf: that means "present". */
const TINTS = ["bg-secondary", "bg-river", "bg-leather", "bg-foreground text-primary", "bg-primary"]

function tintFor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return TINTS[h % TINTS.length]
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] ?? ""
  const last = words.length > 1 ? words[words.length - 1][0] : ""
  return (first + last).toUpperCase()
}

/** A person's photo, or their initials on their own colour. */
export function PersonAvatar({
  name,
  photoUrl,
  seed,
  className,
}: {
  name: string
  photoUrl?: string | null
  /** What picks the colour; an id is best. Falls back to the name. */
  seed?: string
  className?: string
}) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        "relative inline-flex size-11 shrink-0 overflow-hidden rounded-full border-2 border-foreground text-[15px]",
        className,
      )}
    >
      {photoUrl && <AvatarPrimitive.Image src={photoUrl} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback
        delayMs={photoUrl ? 400 : 0}
        aria-hidden="true"
        className={cn("flex size-full items-center justify-center font-extrabold", tintFor(seed ?? name))}
      >
        {initialsOf(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}
