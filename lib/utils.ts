import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * By default a text size throws away any line height written before it, so
 * `cn("leading-none", "text-[0.8125rem]")` quietly came out loose. Here a line height
 * stays until another line height replaces it.
 */
const merge = extendTailwindMerge({ override: { conflictingClassGroups: { "font-size": [] } } })

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs))
}
