"use client"

import { useEffect } from "react"
import { keepOnPhone } from "@/components/public/offline/worker"

/** For a page they'll probably want next, perhaps on the way home: this week's lesson, or tomorrow's reading. */
export function KeepForLater({ path }: { path: string }) {
  useEffect(() => void keepOnPhone(path), [path])
  return null
}
