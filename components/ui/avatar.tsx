"use client"

import { useState } from "react"

import { cn } from "@/lib/utils"

/** A fixed tint per person, so two people without photos don't look the same. Never leaf: that means "present". */
const TINTS = ["bg-secondary", "bg-river", "bg-leather", "on-ink bg-foreground text-primary", "bg-primary text-primary-foreground"]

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

/**
 * A person's photo, or their initials on their own color. The initials are
 * always there, and the photo covers them once it arrives. It's only fetched
 * when it comes near the screen: a list of eighty people is a lot of data for
 * somebody's prepaid load. The circle stays as it is for whoever has very big
 * letters, so the size of the initials is in px.
 */
export function PersonAvatar({
  name,
  photoUrl,
  seed,
  className,
}: {
  name: string
  photoUrl?: string | null
  /** What picks the color; an id is best. Falls back to the name. */
  seed?: string
  className?: string
}) {
  const [broken, setBroken] = useState<string | null>(null)
  return (
    <span
      className={cn(
        "relative inline-flex size-11 shrink-0 overflow-hidden rounded-full border-2 border-edge text-[15px]",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("flex size-full items-center justify-center font-extrabold", tintFor(seed ?? name))}>
        {initialsOf(name)}
      </span>
      {photoUrl && photoUrl !== broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(photoUrl)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  )
}
