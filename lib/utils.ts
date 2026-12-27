import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * By default a text size throws away any line height written before it, so
 * `cn("leading-none", "text-[0.8125rem]")` quietly came out loose. Here a line height
 * stays until another line height replaces it.
 *
 * And it's made for Tailwind 4, where `outline` is a width. Here it's what draws
 * the line at all, so `cn("outline outline-[3px]")` came out without one, and
 * nobody with a keyboard saw where they were.
 */
const WIDTHS = [(value: string) => /^(?:\d+|\[[\d.]+(?:px|rem|em)\])$/.test(value)]
const merge = extendTailwindMerge({
  override: {
    conflictingClassGroups: { "font-size": [] },
    classGroups: {
      "outline-style": [{ outline: ["", "none", "dashed", "dotted", "double"] }],
      "outline-w": [{ outline: WIDTHS }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs))
}
